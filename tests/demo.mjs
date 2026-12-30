/* Двигун демо (engine.js) у Node: ті самі запити, що шлють CRM, адмінка й магазин.   npm run build && npm test */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = (f) => readFileSync(new URL("../" + f, import.meta.url));
const outside = [];
globalThis.fetch = async (url) => String(url).endsWith("sql-wasm-browser.wasm") ? new Response(file("sql-wasm-browser.wasm")) : (outside.push(String(url)), Promise.reject(new TypeError("мережа")));

/* IndexedDB: рівно те, що бере двигун */
const data = new Map();
const later = (o, name) => (setTimeout(() => o[name]?.()), o);
globalThis.indexedDB = { open: () => later({ result: { createObjectStore() {}, transaction: () => later({ objectStore: () => ({
	get: (k) => ({ result: data.get(k) }), put: (v, k) => (data.set(k, structuredClone(v)), {}), clear: () => (data.clear(), {}),
}) }, "oncomplete") } }, "onsuccess") };

const load = () => (0, eval)(file("engine.js").toString()); // ще раз — як нова вкладка
load();
const call = async (path, method = "GET", body) => {
	const res = await CrmDemo.handle("https://demo.example/CRM-DEMO/api/" + path, { method, body: body && JSON.stringify(body) });
	return { status: res.status, body: await res.json() };
};
const ok = async (...a) => { const r = await call(...a); assert.ok(r.status < 300, `${a[0]}: ${r.status} ${JSON.stringify(r.body)}`); return r.body; };
const stockOf = async (slug) => (await ok("products")).find((p) => p.slug === slug).stock;

test("розділи заповнено тестовими даними", async () => {
	const { settings, stats, schema_error } = await ok("shell");
	assert.equal(schema_error, "");
	assert.equal(settings.tg_token, undefined);
	assert.equal(stats.new_deals, 3);
	for (const r of ["deals", "deal_items", "contacts", "companies", "activities", "shipments", "products", "conversations", "audit"]) assert.ok((await ok(r)).length > 2, r);
	const today = new Date().toISOString().slice(0, 10), from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
	assert.ok(JSON.stringify(await ok(`reports?from=${from}&to=${today}`)).length > 200);
});

test("усі контакти явно вигадані", async () => {
	for (const c of await ok("contacts")) {
		assert.match(c.first_name + " " + c.last_name, /^Тестовий Покупець/);
		assert.match(c.phone, /^\+380 00 000 00 \d\d$/);
		assert.match(c.email, /@example\.com$/);
	}
});

test("замовлення: статус списує склад, нестачу не пропускає", async () => {
	const was = await stockOf("TEST-008"), deal = await ok("deals", "POST", { title: "Тест", items: [{ slug: "TEST-008", quantity: 2 }] });
	assert.equal(await stockOf("TEST-008"), was);
	await ok("deals/" + deal.id, "PUT", { stage: "contacted" });
	assert.equal(await stockOf("TEST-008"), was - 2);
	assert.equal((await call("deals", "POST", { title: "Тест", stage: "contacted", items: [{ slug: "TEST-008", quantity: 999 }] })).status, 409);
	await ok("deals/" + deal.id, "DELETE");
	assert.equal(await stockOf("TEST-008"), was);
});

test("звʼязки між таблицями працюють, як у D1", async () => {
	const deal = await ok("deals", "POST", { title: "Тест", items: [{ slug: "TEST-008", quantity: 1 }] });
	await ok("deals/" + deal.id, "DELETE");
	assert.ok(!(await ok("deal_items")).some((i) => i.deal_id === deal.id));
});

test("листування й посилка", async () => {
	await ok("conversations/1/messages", "POST", { text: "Привіт" });
	await ok("conversations/2/messages", "POST", { text: "Привіт" });
	assert.equal((await ok("conversations/1")).messages.at(-1).text, "Привіт");
	await ok("shipments", "POST", { deal_id: 124, number: "00000000009999" });
	assert.ok((await ok("shipments")).some((s) => s.number === "00000000009999"));
});

test("додатковий розділ «Послуги» вмикається й рахує оплати", async () => {
	assert.equal((await ok("shell")).settings.services, undefined);
	assert.ok(file("ui/services.js").toString().includes("svc = (() =>"));
	await ok("settings", "PUT", { services: "1" });
	const { id, next_pay } = await ok("services", "POST", { name: "Тест", state: "active", price_minor: 10000, period_months: 1 });
	assert.ok((await ok(`services/${id}/pay`, "POST", { amount_minor: 10000, next_was: next_pay })).service.next_pay > next_pay);
	assert.equal((await ok("services")).find((s) => s.id === id).debt_minor, 0);
	await ok("services/" + id, "DELETE");
	assert.deepEqual(await ok("services"), []);
});

test("токени й особисті дані не зберігаються", async () => {
	await ok("settings", "PUT", { tg_token: "123456:SECRET" });
	const { body } = await call("public/order", "POST", {
		orderId: "t1", name: "Справжнє Імʼя", firstName: "Справжнє", lastName: "Імʼя", phone: "+380671112233", email: "real@mail.test", notes: "Справжнє Імʼя", consent: { given: true, text: "Згоден" },
		delivery: { method: "Курʼєр", city: "Тестове місто", street: "вул. Справжня", building: "7", address: "вул. Справжня, 7" }, items: [{ crmId: "TEST-009", quantity: 1, unitPriceMinor: 32000, title: "Тестова кепка, синя" }],
	});
	assert.ok(body.ok, JSON.stringify(body));
	assert.equal(body.chat, null);
	await ok("public/contact", "POST", { name: "Справжнє Імʼя", phone: "+380671112233", message: "Справжній текст", consent: { given: true } });
	const saved = Buffer.from(data.get("bytes")).toString("utf8");
	for (const s of ["SECRET", "Справжн", "671112233", "real@mail"]) assert.ok(!saved.includes(s), s);
	const deals = await ok("deals?stage=new");
	assert.equal(deals[0].id, body.deal_id);
	assert.ok((await ok("activities")).some((a) => a.type === "note" && a.notes.includes("Тестове повідомлення")));
});

test("довідник Нової Пошти: у CRM і в кошику", async () => {
	const [city] = (await ok("public/np/cities?q=Київ")).items;
	assert.equal((await ok(`public/np/warehouses?city=${city.ref}&kind=branch`)).items.length, 2);
	assert.equal((await ok(`public/np/warehouses?city=${city.ref}&kind=postomat`)).items.length, 1);
	assert.equal((await ok(`public/np/streets?city=${city.ref}&q=Те`)).items.length, 3);
	assert.ok(JSON.stringify(await ok("np/cities?q=Київ")).includes("Тестове місто"));
});

test("склад для адмінки", async () => {
	const { products } = await ok("catalog");
	assert.equal(products.length, 28);
	const r = await ok("catalog", "POST", { products: [{ slug: "TEST-NEW", name: "Тестовий новий", price_minor: 100, stock: 5, min_stock: 1, track: 1 }] });
	assert.deepEqual(r.added, ["TEST-NEW"]);
});

test("інша вкладка бачить зміни, «Почати спочатку» їх прибирає", async () => {
	const first = globalThis.CrmDemo;
	load();
	assert.notEqual(globalThis.CrmDemo, first);
	assert.equal(await stockOf("TEST-NEW"), 5);
	await ok("products", "POST", { name: "З другої вкладки", price_minor: 1 });
	globalThis.CrmDemo = first;
	assert.ok((await ok("products")).some((p) => p.name === "З другої вкладки"));
	await CrmDemo.reset();
	assert.equal((await ok("products")).length, 28);
});

test("назовні не пішло жодного запиту", () => assert.deepEqual(outside, []));
