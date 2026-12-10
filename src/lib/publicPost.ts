import { NextResponse, type NextRequest } from 'next/server'

const MAX_BODY_BYTES = 16 * 1024
const NO_STORE = { 'Cache-Control': 'no-store' }

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })

/**
 * Read a small JSON body from a same-origin POST. Requiring application/json and a matching
 * Origin keeps other sites from submitting the form on a visitor's behalf.
 */
export const readJson = async (req: NextRequest): Promise<{ ok: true; body: unknown } | { ok: false; res: NextResponse }> => {
  if (!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return { ok: false, res: json({ error: 'json_required' }, 415) }
  const origin = req.headers.get('origin')
  if (origin && origin !== req.nextUrl.origin && origin !== process.env.NEXT_PUBLIC_SITE_URL)
    return { ok: false, res: json({ error: 'bad_origin' }, 403) }
  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > MAX_BODY_BYTES) return { ok: false, res: json({ error: 'too_large' }, 413) }
  const text = await req.text()
  if (text.length > MAX_BODY_BYTES) return { ok: false, res: json({ error: 'too_large' }, 413) }
  try {
    return { ok: true, body: JSON.parse(text) }
  } catch {
    return { ok: false, res: json({ error: 'invalid_json' }, 400) }
  }
}
