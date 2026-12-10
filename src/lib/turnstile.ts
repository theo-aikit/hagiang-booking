/**
 * Cloudflare Turnstile check for public forms.
 * TURNSTILE_SECRET_KEY unset: skipped in development and previews, refused in production
 * (VERCEL_ENV=production), so launching without the key fails closed.
 */
export const turnstileEnabled = () => Boolean(process.env.TURNSTILE_SECRET_KEY)

export const verifyTurnstile = async (token: unknown, ip: string): Promise<boolean> => {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return process.env.VERCEL_ENV !== 'production'
  if (typeof token !== 'string' || !token || token.length > 2048) return false
  const body = new URLSearchParams({ secret, response: token })
  if (ip !== 'unknown') body.set('remoteip', ip)
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5000),
    })
    const data = (await res.json()) as { success?: boolean }
    return data.success === true
  } catch {
    return false
  }
}
