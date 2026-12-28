/* Замість модуля cloudflare:workers */
export class WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }
export const env = { PUBLIC_ORIGINS: globalThis.location?.origin || "" };
