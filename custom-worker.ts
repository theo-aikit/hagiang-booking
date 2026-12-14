/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
// Worker entry: OpenNext's generated worker plus a scheduled() handler for Cron Triggers.
// Build first (`opennextjs-cloudflare build`), then wrangler bundles this file (wrangler.jsonc `main`).
// (`.open-next/` only exists after a build, so this file cannot be type-checked in CI.)
import handler from './.open-next/worker.js'

type Env = CloudflareEnv & { CRON_SECRET?: string }

const worker = {
  fetch: handler.fetch,

  /**
   * Cron Trigger (wrangler.jsonc `triggers.crons`, hourly): call GET /api/cron inside this Worker
   * with the cron secret, so the job runs the same code, auth and logging as the HTTP route.
   */
  async scheduled(_controller: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    if (!env.CRON_SECRET) {
      console.error('[cron] CRON_SECRET is not set: skipped')
      return
    }
    const req = new Request('https://cron.internal/api/cron', { headers: { authorization: `Bearer ${env.CRON_SECRET}` } })
    const res: Response = await handler.fetch(req, env, ctx)
    if (!res.ok) throw new Error(`[cron] /api/cron answered ${res.status}`)
  },
}

export default worker

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from './.open-next/worker.js'
