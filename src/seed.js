/* Тестові дані демо-CRM. Усе вигадане й так і підписане. Дати рахуються від першого відкриття, тож дані завжди «свіжі».
   Товари — ті самі, що в демо-адмінці (../admin-test/demo-files.json, підставляє tools/build.mjs): склад у них спільний */
import { splitSql, SCHEMA_VERSION } from "../../crm/schema.js";
import SCHEMA_SQL from "../../crm/schema.sql";
import { phoneKey } from "../../crm/shared.js";

const PRODUCTS = __PRODUCTS__;
const CITY = ["Тестове місто", "Тестівка", "Зразкове", "Приклад-Подільський"];
const BRANCH = ["Відділення №1: вул. Тестова, 1", "Відділення №2: вул. Зразкова, 2", "Поштомат №1001: вул. Прикладна, 3"];
const PAY = ["Накладений платіж", "Оплата карткою", "Накладений платіж", "Готівка"];
const STAGE = { won: "Виконані", lost: "Відмовлено" };
const two = (n) => String(n).padStart(2, "0");

/* [статус, скільки годин тому, покупець, [[товар, штук], …]] — від найстаршого */
const ORDERS = [
	["won", 1390, 1, [["TEST-004-S", 1]]], ["won", 1300, 2, [["TEST-008", 1], ["TEST-009", 1]]], ["won", 1210, 3, [["TEST-001-M", 2]]],
	["lost", 1150, 4, [["TEST-006-L", 1]]], ["won", 1060, 5, [["TEST-005-L", 1], ["TEST-006-L", 1]]], ["won", 960, 1, [["TEST-002-L", 3]]],
	["won", 880, 6, [["TEST-007-M", 1]]], ["won", 790, 7, [["TEST-004-L", 1]]], ["won", 700, 2, [["TEST-003-S", 2], ["TEST-009", 1]]],
	["lost", 640, 8, [["TEST-005-XL", 1]]], ["won", 560, 9, [["TEST-008", 2]]], ["won", 470, 10, [["TEST-006-M", 1], ["TEST-001-S", 1]]],
	["won", 390, 3, [["TEST-004-M", 1]]], ["won", 310, 11, [["TEST-002-S", 1], ["TEST-007-S", 1]]], ["won", 240, 5, [["TEST-005-M", 1]]],
	["proposal", 170, 12, [["TEST-006-S", 1], ["TEST-003-L", 1]]], ["proposal", 122, 6, [["TEST-008", 1]]], ["proposal", 97, 1, [["TEST-004-S", 1]]],
	["qualified", 73, 7, [["TEST-001-XL", 2]]], ["qualified", 51, 8, [["TEST-005-L", 1]]], ["contacted", 47, 9, [["TEST-006-L", 2]]],
	["contacted", 27, 10, [["TEST-002-XL", 1], ["TEST-009", 1]]], ["new", 21, 11, [["TEST-001-S", 2]]], ["new", 3, 12, [["TEST-009", 1]]], ["new", 0.4, 4, [["TEST-008", 1], ["TEST-007-L", 1]]],
];
const FIRST_ORDER = 101;

export function seed(db) {
	const now = Date.now(), stamp = (hours) => new Date(now - hours * 3600e3).toISOString().slice(0, 19).replace("T", " "), day = (n) => stamp(-24 * n).slice(0, 10);
	const add = (table, row) => {
		const keys = Object.keys(row);
		db.run(`INSERT INTO ${table} (${keys}) VALUES (${keys.map(() => "?")})`, Object.values(row));
	};
	for (const sql of splitSql(SCHEMA_SQL).filter((s) => !/^PRAGMA/i.test(s))) db.run(sql);

	const settings = {
		schema_version: SCHEMA_VERSION, companies: "1", delete_buttons: "1", timezone: "Europe/Kyiv",
		tg_token: "demo", tg_chat_id: "1", tgc_token: "demo", tgc_name: "Тестовий бот", ig_token: "demo", ig_account_name: "Тестовий акаунт", ig_token_until: day(50), client_ttn_other: "1",
	};
	for (const [key, value] of Object.entries(settings)) add("settings", { key, value: String(value) });

	for (const p of PRODUCTS) add("products", { slug: p.slug, name: p.name, price_minor: p.price_minor, stock: p.stock, min_stock: p.min_stock, track: p.track, created_at: stamp(1500) });
	for (let i = 1; i <= 3; i++) add("companies", { name: `Тестова компанія ${i}`, domain: `test${i}.example.com`, industry: "Приклад галузі", notes: "Вигадана компанія для ознайомлення", created_at: stamp(1450) });

	const buyers = [null];
	for (let i = 1; i <= 12; i++) {
		const b = { name: `Тестовий Покупець ${two(i)}`, phone: `+380 00 000 00 ${two(i)}`, email: `pokupets${two(i)}@example.com`, city: CITY[i % 4], branch: BRANCH[i % 3] };
		buyers.push(b);
		const deals = ORDERS.filter((o) => o[2] === i), first = deals[0];
		add("contacts", {
			first_name: "Тестовий", last_name: `Покупець ${two(i)}`, email: b.email, phone: b.phone, phone_key: phoneKey(b.phone), company_id: i % 4 === 0 ? i / 4 : null,
			status: deals.some((o) => o[0] === "won") ? "customer" : deals.some((o) => o[0] === "lost") ? "prospect" : "lead", notes: "Вигаданий контакт: такої людини немає",
			delivery_city: b.city, delivery_warehouse: b.branch, delivery_recipient: b.name, delivery_phone: b.phone, created_at: stamp(first[1]),
		});
	}

	const audit = [], bySlug = new Map(PRODUCTS.map((p) => [p.slug, p]));
	let ttn = 0;
	ORDERS.forEach(([stage, ago, who, lines], n) => {
		const id = FIRST_ORDER + n, b = buyers[who], pay = PAY[n % 4], items = lines.map(([slug, quantity]) => ({ ...bySlug.get(slug), quantity }));
		const amount = items.reduce((sum, i) => sum + i.price_minor * i.quantity, 0) / 100, sold = stage !== "new" && stage !== "lost";
		add("deals", {
			id, title: items.length === 1 ? items[0].name : `Замовлення з сайту (${items.length} позиції)`, contact_id: who, company_id: who % 4 === 0 ? who / 4 : null, amount, stage, payment_method: pay,
			notes: "Замовлення з сайту\nТестове замовлення: насправді його ніхто не робив", stock_applied: sold ? 1 : 0, order_id: `test-order-${id}`, chat_token: id.toString(16).padStart(16, "0"),
			delivery: JSON.stringify({ name: b.name, firstName: "Тестовий", lastName: `Покупець ${two(who)}`, phone: b.phone, email: b.email, method: "Нова Пошта", type: who % 3 === 2 ? "postomat" : "branch", city: b.city, region: "Тестова обл.", branch: b.branch }),
			consent_at: stamp(ago), consent_text: "Приклад згоди на обробку персональних даних", created_at: stamp(ago),
		});
		for (const i of items) add("deal_items", { deal_id: id, slug: i.slug, crm_id: i.slug, name: i.name, quantity: i.quantity, unit_price_minor: i.price_minor, client_price_minor: i.price_minor, taken: sold ? i.quantity : 0, created_at: stamp(ago) });
		audit.push([ago, "Сайт", "create", "deals", id, { amount: [null, amount], stage: [null, "new"] }]);
		if (stage !== "new") audit.push([ago * 0.9, "manager@example.com", "update", "deals", id, { stage: ["new", stage] }]);
		if (stage !== "won" && stage !== "proposal") return;
		const done = stage === "won", other = n % 6 === 3, cod = pay === PAY[0];
		add("shipments", {
			deal_id: id, contact_id: who, number: String(++ttn).padStart(other ? 10 : 14, "0"), status: other ? null : done ? "Відправлення отримано (приклад)" : n % 2 ? "Прибув у відділення (приклад)" : "Прямує до міста одержувача (приклад)", status_code: other ? null : done ? (cod ? "11" : "9") : n % 2 ? "7" : "5",
			city: b.city, warehouse: b.branch, recipient: b.name, phone: b.phone, service_type: who % 3 === 2 ? "WarehousePostomat" : "WarehouseWarehouse", cod_amount: cod ? amount : null, carrier: other ? "Meest" : null,
			raw: "{}", created_at: stamp(ago * 0.9), updated_at: stamp(ago * 0.8),
		});
	});

	const TASKS = [
		["call", "Тестове завдання: передзвонити покупцю", 11, 123, 0, 0], ["task", "Тестове завдання: спакувати замовлення", 7, 119, 0, 0], ["email", "Тестове завдання: надіслати розмірну сітку", 10, 122, 1, 0],
		["task", "Тестове завдання: прострочене, щоб показати позначку", 9, 121, -1, 0], ["meeting", "Тестова зустріч із постачальником", null, null, 4, 0], ["task", "Тестове завдання: поповнити склад", null, null, 2, 0],
		["call", "Тестове завдання: уже виконане", 6, 117, -3, 1],
	];
	for (const [type, subject, contact_id, deal_id, due, done] of TASKS) add("activities", { type, subject, contact_id, deal_id, due_date: day(due), done, notes: "Приклад завдання", created_at: stamp(100) });
	add("activities", { type: "note", subject: "Повідомлення з сайту", contact_id: 12, done: 0, notes: "Тестове повідомлення з форми звʼязку: чи є худі інших кольорів?\nЗгода на обробку даних: приклад", created_at: stamp(5) });

	const CHATS = [
		["telegram", 12, 124, 1, [[4, "in", "Добрий день! Це тестове повідомлення. Чи є кепка в наявності?"], [3.5, "out", "Вітаємо! Це приклад відповіді менеджера: так, є."], [2.8, "in", "Дякую, оформлюю. (Приклад листування)"]]],
		["instagram", 10, 122, 1, [[26, "in", "Тестове запитання: який розмір обрати на зріст 180?"], [6, "in", "І ще приклад другого повідомлення без відповіді"]]],
		["telegram", 6, 117, 0, [[121, "out", `Ваше замовлення №117 оформлено до відправки. ТТН: ${"15".padStart(14, "0")} (приклад)`], [119, "in", "Дякую! Тестова відповідь."]]],
		["instagram", 3, null, 0, [[390, "in", "Тестовий відгук: усе підійшло"], [389, "out", "Дякуємо! Це теж приклад."]]],
	];
	CHATS.forEach(([channel, contact_id, deal, unread, list], i) => {
		const last = list.at(-1), lastIn = list.filter((m) => m[1] === "in").at(-1);
		add("conversations", { id: i + 1, channel, external_id: `test-${i + 1}`, name: buyers[contact_id].name, phone: buyers[contact_id].phone, contact_id, last_message: last[2], last_at: stamp(last[0]), last_in_at: stamp(lastIn[0]), unread: unread && list.filter((m) => m[1] === "in").length, created_at: stamp(list[0][0]) });
		list.forEach(([ago, direction, text], k) => add("messages", { conversation_id: i + 1, direction, text, external_id: `test-${i + 1}-${k}`, status: direction === "out" ? "sent" : null, created_at: stamp(ago) }));
		if (deal) db.run("UPDATE deals SET conversation_id = ? WHERE id = ?", [i + 1, deal]);
	});

	audit.push([90, "manager@example.com", "update", "products", 25, { stock: [5, 2] }], [30, "manager@example.com", "login", "session", "0", null]);
	for (const [ago, actor, action, entity, id, changes] of audit.sort((a, b) => b[0] - a[0])) add("audit_log", { created_at: stamp(ago), actor, action, entity, entity_id: String(id), changes: changes && JSON.stringify(changes) });
}
