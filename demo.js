/*
 * Демо-версія CRM. Сторінка (index.html) — та сама, що в робочому проєкті, і про демо не знає.
 * Цей файл стоїть перед її кодом: запити /api/… віддає двигуну (engine.js) у цьому ж браузері й показує смугу зверху.
 */
(() => {
	const LABEL = "Версія лише для ознайомлення. v12.2026";
	const realFetch = window.fetch.bind(window);
	window.fetch = (input, init) => {
		const url = new URL(input instanceof Request ? input.url : String(input), document.baseURI);
		return url.origin === location.origin && url.pathname.startsWith("/api/") ? CrmDemo.handle(url, init) : realFetch(input, init);
	};
	navigator.sendBeacon = () => false;

	/* Надіслані в чат фото лежать у базі демо, а не на сервері */
	document.addEventListener("error", async (e) => {
		const img = e.target;
		if (img.tagName !== "IMG" || !/\/webhook\/media\//.test(img.src)) return;
		const res = await CrmDemo.handle(img.src);
		if (!res.ok) return;
		img.src = URL.createObjectURL(await res.blob());
		if (img.parentElement.tagName === "A") img.parentElement.href = img.src;
	}, true);

	document.addEventListener("DOMContentLoaded", () => {
		const bar = document.createElement("div"), text = document.createElement("b"), note = document.createElement("span"), button = document.createElement("button");
		bar.className = "demo-bar";
		bar.setAttribute("role", "note");
		text.textContent = LABEL;
		note.textContent = "Дані тестові, зміни лишаються тільки у вашому браузері.";
		button.type = "button";
		button.textContent = "Почати спочатку";
		button.title = "Повернути початкові тестові дані";
		button.onclick = async () => {
			if (!confirm("Повернути початкові тестові дані CRM? Усе, що ви тут змінили, зникне.")) return;
			await CrmDemo.reset();
			location.reload();
		};
		bar.append(text, note, button);
		document.body.prepend(bar);
	});
})();
