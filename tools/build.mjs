/*
 * Збирає демо з робочого проєкту:   npm install && npm run build
 *   index.html, ui/ — інтерфейс ../crm; engine.js — код ../crm і ../crm-public разом із src/; тестові товари — з ../admin-test.
 * Робочих файлів не чіпає: звідти лише читає.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const OUT = join(dirname(fileURLToPath(import.meta.url)), ".."), CRM = join(OUT, "../crm"), src = (f) => join(OUT, "src", f);
const { crm } = JSON.parse(readFileSync(join(OUT, "../admin-test/demo-files.json"), "utf8"));

/* ---------- двигун ---------- */
const swap = {
	name: "demo",
	setup(b) {
		b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({ path: src("cloudflare.js") }));
		b.onResolve({ filter: /^\.\/access\.js$/ }, () => ({ path: src("access.js") }));
		// Сторінки двигун не віддає, а Нова Пошта за токеном і в робочій CRM вимкнена
		b.onResolve({ filter: /^\.\/(index\.html|reports\.ui\.js|services\.ui\.js|novaposhta-later(\.ui)?\.js)$/ }, (a) => ({ path: a.path, namespace: "none" }));
		b.onLoad({ filter: /.*/, namespace: "none" }, () => ({ contents: 'export default "";' }));
	},
};
const { outputFiles: [{ text }] } = await build({
	entryPoints: [src("engine.js")], bundle: true, write: false, minify: true, format: "iife", platform: "browser", target: "es2022", charset: "utf8", legalComments: "none",
	loader: { ".sql": "text" }, plugins: [swap], inject: [src("net.js")], external: ["fs", "path", "crypto"], define: { __PRODUCTS__: JSON.stringify(crm.products) },
});
writeFileSync(join(OUT, "engine.js"), text.replace("@@VERSION@@", createHash("sha1").update(text).digest("hex").slice(0, 12)));
copyFileSync(join(OUT, "node_modules/sql.js/dist/sql-wasm-browser.wasm"), join(OUT, "sql-wasm-browser.wasm"));

/* ---------- сторінка ---------- */
let page = readFileSync(join(CRM, "index.html"), "utf8");
const put = (from, to) => {
	if (page.split(from).length !== 2) throw new Error("index.html CRM змінився: не знайдено " + from);
	page = page.replace(from, () => to);
};
put("<title>CRM</title>", `<title>CRM · демо</title>
<meta name="robots" content="noindex, nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<script src="engine.js"></script>
<script src="demo.js"></script>`);
put("</head>", '<link rel="stylesheet" href="demo.css">\n</head>');
put('href="/admin/"', 'href="../admin-test/"');
put('"/ui/reports.js"', '"ui/reports.js"');
put('"/ui/services.js"', '"ui/services.js"');
writeFileSync(join(OUT, "index.html"), page);
mkdirSync(join(OUT, "ui"), { recursive: true });
copyFileSync(join(CRM, "reports.ui.js"), join(OUT, "ui/reports.js"));
copyFileSync(join(CRM, "services.ui.js"), join(OUT, "ui/services.js"));
writeFileSync(join(OUT, ".nojekyll"), "");
console.log(`Готово: engine.js — ${Math.round(text.length / 1024)} КБ, товарів — ${crm.products.length}`);
