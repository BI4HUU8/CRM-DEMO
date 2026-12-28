/* База D1 поверх SQLite у браузері (sql.js): рівно те, чим користується код воркерів */
const plain = (v) => (typeof v === "boolean" ? Number(v) : v === undefined ? null : v);

class Statement {
	constructor(db, sql, args = []) { Object.assign(this, { db, sql, args }); }
	bind(...args) { return new Statement(this.db, this.sql, args.map(plain)); }
	exec() {
		const st = this.db.prepare(this.sql), results = [];
		try {
			st.bind(this.args);
			while (st.step()) results.push(st.getAsObject());
		} finally { st.free(); }
		return { success: true, results, meta: { changes: this.db.getRowsModified() } };
	}
	async all() { return this.exec(); }
	async run() { return this.exec(); }
	async first() { return this.exec().results[0] ?? null; }
}

export const d1 = (db) => ({
	prepare: (sql) => new Statement(db, sql),
	async batch(list) {
		db.run("BEGIN");
		try { const out = list.map((s) => s.exec()); db.run("COMMIT"); return out; }
		catch (e) { db.run("ROLLBACK"); throw e; }
	},
});
