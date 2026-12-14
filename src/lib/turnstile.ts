/**
 * Cloudflare Turnstile check for public forms.
 * TURNSTILE_SECRET_KEY unset: skipped in development and previews, refused in production
 * (APP_ENV/VERCEL_ENV=production, or a Worker with neither set), so launching without the key fails closed.
 */
import { isProductionDeploy } from './env'

export const turnstileEnabled = () => Boolean(process.env.TURNSTILE_SECRET_KEY)

export const TURNSTILE_ACTION = 'book'

export const verifyTurnstile = async (token: unknown, ip: string, hostname?: string): Promise<boolean> => {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return !isProductionDeploy()
  if (typeof token !== 'string' || !token || token.length > 2048) return false
  const body = new URLSearchParams({ secret, response: token })
  if (ip !== 'unknown') body.set('remoteip', ip)
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5000),
    })
    const data = (await res.json()) as { success?: boolean; action?: string; hostname?: string }
    // A token solved for another form or another site must not count here.
    return data.success === true && data.action === TURNSTILE_ACTION && (!hostname || !data.hostname || data.hostname === hostname)
  } catch {
    return false
  }
}
