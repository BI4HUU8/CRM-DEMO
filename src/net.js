/* Замість мережі: Telegram, Instagram і довідник Нової Пошти відповідають тут же, назовні не йде нічого.
   Збирання (tools/build.mjs) підставляє цю функцію на місце кожного fetch у коді воркерів */
const ok = (data) => new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } });
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`; // справжніх кодів НП такого вигляду немає

const CITIES = ["Тестове місто", "Тестівка", "Зразкове", "Приклад-Подільський"].map((name, i) => ({
	DeliveryCity: id(i + 1), MainDescription: name, Present: `${name}, Тестова обл.`, Area: "Тестова", ParentRegionCode: "обл.",
}));
const POINTS = [["Відділення №1: вул. Тестова, 1", "1"], ["Відділення №2: вул. Зразкова, 2", "2"], ["Поштомат №1001: вул. Прикладна, 3", "1001"]].map(([Description, Number], i) => ({
	Ref: id(101 + i), Description, Number, WarehouseStatus: "Working", CategoryOfWarehouse: i === 2 ? "Postomat" : "Branch", MaxDeclaredCost: "0",
}));
const STREETS = ["Тестова", "Зразкова", "Прикладна"].map((Description, i) => ({ Ref: id(201 + i), StreetsType: "вул.", Description }));

function novaPoshta({ calledMethod, methodProperties: p }) {
	// Міста й вулиці — однакові для будь-якого запиту: інакше відвідувач, шукаючи справжнє місто, бачив би порожній список
	const data = calledMethod === "searchSettlements" ? [{ Addresses: CITIES }]
		: calledMethod === "getStreet" ? STREETS
		: calledMethod === "getWarehouses" ? POINTS.filter((w) => (p.Ref ? w.Ref === p.Ref : !p.TypeOfWarehouseRef || w.CategoryOfWarehouse === "Postomat"))
		: null;
	return ok(data ? { success: true, data } : { success: false, errors: ["у демо-версії цього немає"] });
}

let last = Date.now();
function telegram(method, body) {
	const chat = { id: body.chat_id || "1", type: "private", first_name: "Тестовий власник" };
	// Назва бота з 4 літер: такої в Telegram бути не може, тож посилання на чужого бота не зʼявиться
	const result = method === "getMe" ? { id: 1, username: "demo", first_name: "Тестовий бот" }
		: method === "getWebhookInfo" ? { url: "" }
		: method === "getUpdates" ? [{ update_id: 1, message: { chat } }]
		: /^send/.test(method) ? { message_id: ++last, chat } : true;
	return ok({ ok: true, result });
}

function instagram(path) {
	if (path.endsWith("/refresh_access_token")) return ok({ access_token: "demo", expires_in: 5184000 });
	if (path.endsWith("/messages")) return ok({ message_id: `demo-${++last}` });
	return ok(path.endsWith("/me") ? { id: "1", user_id: "1", name: "Тестовий акаунт" } : { success: true, data: [] });
}

export async function fetch(input, init = {}) {
	const url = new URL(input), body = typeof init.body === "string" ? JSON.parse(init.body) : {};
	if (url.hostname === "api.novaposhta.ua") return novaPoshta(body);
	if (url.hostname === "api.telegram.org") return telegram(url.pathname.split("/").pop(), body);
	if (/^graph\.(instagram|facebook)\.com$/.test(url.hostname)) return instagram(url.pathname);
	throw new TypeError("у демо-версії назовні нічого не надсилається");
}
