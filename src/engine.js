/* Двигун демо: справжній код CRM (../crm) і приймача замовлень (../crm-public), але в браузері відвідувача.
   Замість D1 — SQLite у памʼяті, збережений в IndexedDB «crm-demo»; замість мережі — net.js.
   Ним користуються сторінка CRM (demo.js) і демо-адмінка з тестовим магазином (../admin-test/demo.js): домен у них один, тож і база спільна.
   window.CrmDemo = { handle(адреса, init) → Response, reset() } */
import initSqlJs from "sql.js/dist/sql-wasm-browser.js";
import crm, { Orders } from "../../crm/worker.js";
import site from "../../crm-public/worker.js";
import { SECRET_KEYS } from "../../crm/shared.js";
import { d1 } from "./d1.js";
import { seed } from "./seed.js";

const VERSION = "@@VERSION@@"; // дані чи код змінилися — у відвідувача починаємо спочатку
const ROOT = globalThis.document?.currentScript ? new URL(".", document.currentScript.src).href : "https://demo.example/";
const BUYER = { name: "Тестовий Покупець", firstName: "Тестовий", lastName: "Покупець", phone: "+380 00 000 00 00", email: "test@example.com" };

/* ---------- IndexedDB: один запис { version, stamp, bytes } ---------- */
let opened = null;
const store = () => (opened ??= new Promise((ok, no) => {
	const r = indexedDB.open("crm-demo", 1);
	r.onupgradeneeded = () => r.result.createObjectStore("kv");
	r.onsuccess = () => ok(r.result);
	r.onerror = () => { opened = null; no(r.error); };
}));
const kv = async (mode, fn) => {
	const t = (await store()).transaction("kv", mode), r = fn(t.objectStore("kv"));
	return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); });
};

/* ---------- База ---------- */
let sql = null, db = null, stamp = "", changes = 0;
const count = () => db.exec("SELECT total_changes()")[0].values[0][0];
const use = (bytes) => {
	db?.close();
	db = new sql.Database(bytes);
	db.run("PRAGMA foreign_keys = ON"); // у D1 так завжди
};
async function save() {
	const bytes = db.export();
	db.run("PRAGMA foreign_keys = ON"); // export() відкриває базу заново
	changes = count();
	stamp = crypto.randomUUID();
	await kv("readwrite", (s) => { s.put(bytes, "bytes"); return s.put({ version: VERSION, stamp }, "head"); });
}
async function fresh() {
	use();
	db.run("BEGIN");
	seed(db);
	db.run("COMMIT");
	await save();
}
/* Базу могла змінити інша вкладка (адмінка, магазин): звіряємо позначку перед кожним запитом */
async function ready() {
	if (!sql) {
		const wasm = await globalThis.fetch(ROOT + "sql-wasm-browser.wasm");
		if (!wasm.ok) throw new Error("не завантажилась база демо-версії");
		sql = await initSqlJs({ wasmBinary: await wasm.arrayBuffer() });
	}
	const head = await kv("readonly", (s) => s.get("head"));
	if (head?.version !== VERSION) return fresh();
	if (db && head.stamp === stamp) return;
	use(await kv("readonly", (s) => s.get("bytes")));
	stamp = head.stamp;
	changes = count();
}

/* ---------- Запит ---------- */
const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/* Те, що люди вписують за звичкою, у демо не зберігаємо навіть у їхньому браузері: токени, імʼя, телефон, адресу */
function clean(path, body) {
	if (!body || typeof body !== "object") return body;
	if (path === "/api/settings") for (const k of SECRET_KEYS) if (String(body[k] ?? "").trim()) body[k] = "demo";
	if (!path.startsWith("/api/public/")) return body;
	const out = { ...body, ...BUYER, email: body.email ? BUYER.email : undefined, messengerContact: undefined, notes: undefined };
	if (path.endsWith("/contact")) return { ...out, subject: undefined, message: "Тестове повідомлення з форми сайту" };
	if (out.delivery && typeof out.delivery === "object") {
		out.delivery = { ...out.delivery };
		for (const [k, v] of Object.entries({ street: "вул. Тестова", building: "1", flat: "1", address: "вул. Тестова, 1" })) if (out.delivery[k]) out.delivery[k] = v;
	}
	return out;
}

async function run(path, search, init) {
	await ready();
	const jobs = [], ctx = { waitUntil: (p) => jobs.push(p) };
	const env = { DB: d1(db), NOVA_POSHTA: "later", PUBLIC_ORIGIN: ROOT.replace(/\/$/, "") };
	const method = (init.method || "GET").toUpperCase();
	let body = init.body;
	if (typeof body === "string") try { body = JSON.stringify(clean(path, JSON.parse(body))); } catch { /* розбереться воркер */ }
	const request = new Request(new URL(path + search, ROOT), { method, body: method === "GET" ? undefined : body, headers: { "content-type": "application/json" } });
	const res = path.startsWith("/api/public/")
		? await site.fetch(request, { CRM_ORDERS: new Orders(ctx, env) }, ctx)
		: await crm.fetch(request, env, ctx);
	while (jobs.length) await jobs.shift();
	if (count() !== changes) await save();
	return res;
}

/* По одному запиту на всі вкладки: база лежить одним записом */
const alone = (fn) => navigator.locks.request("crm-demo", fn);

globalThis.CrmDemo = {
	version: VERSION,
	async handle(input, init = {}) {
		const url = new URL(input, ROOT), path = /\/(?:api|webhook\/media)\/.*$/.exec(url.pathname)?.[0];
		if (!path) return answer(404, { error: "Not found" });
		if (path.startsWith("/api/messengers/instagram/media") || path.startsWith("/api/messengers/instagram/photo")) return answer(400, { error: "у демо-версії Instagram не підключено. Спробуйте файл із товарами або готовий набір" });
		if (path === "/api/indexnow") return answer(400, { error: "у демо-версії назовні нічого не надсилається" });
		try { return await alone(() => run(path, url.search, init)); }
		catch (e) { console.error("Демо CRM:", e); return answer(503, { error: "демо-версія не запустилась: " + (e?.message || e) }); }
	},
	reset: () => alone(async () => { await kv("readwrite", (s) => s.clear()); db?.close(); db = null; stamp = ""; }),
};
