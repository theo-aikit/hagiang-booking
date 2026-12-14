import { NextResponse, type NextRequest } from 'next/server'
import { cronAuthorized, runCron } from '@/lib/cron'
import { getPayloadClient } from '@/lib/payload'

export const maxDuration = 60

/**
 * GET /api/cron: called by Vercel Cron (vercel.json) with `Authorization: Bearer $CRON_SECRET`.
 * Expires unpaid holds, extends the 180-day inventory window and purges old rate-limit rows and anonymises
 * guest data past its retention period (src/lib/retention.ts).
 * Every step is idempotent, so a retried or doubled run does no harm.
 */
export async function GET(req: NextRequest) {
  if (!cronAuthorized(req.headers.get('authorization'))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const payload = await getPayloadClient()
  const result = await runCron(payload)
  // Counts and booking codes only: no guest data in cron logs.
  payload.logger.info(`cron: expired ${result.expired.length}, failed ${result.failed.length}, orphan holds released ${result.orphanHoldsReleased}, inventory +${result.inventoryRowsAdded}, rate limits -${result.rateLimitsPurged}, anonymised ${result.guestsAnonymised}`)
  return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } })
}
