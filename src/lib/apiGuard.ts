import { APIError, type CollectionBeforeOperationHook, type CollectionConfig } from 'payload'
import { clientIp, hit, LIMITS, type Limit } from './rateLimit'

/** Most documents an anonymous REST/GraphQL read may return at once (issue #2). */
export const PUBLIC_MAX_LIMIT = 50
/** Deepest relationship population an anonymous REST/GraphQL read may ask for. */
export const PUBLIC_MAX_DEPTH = 2

const AUTH_LIMITS: Partial<Record<string, Limit>> = {
  login: LIMITS.loginIp,
  forgotPassword: LIMITS.forgotPasswordIp,
  resetPassword: LIMITS.resetPasswordIp,
}
const READS = new Set(['read', 'readDistinct', 'count'])

const GUARDED = 'apiGuardDone'

const tooMany = () => new APIError('Too many requests. Try again later.', 429, undefined, true)

/**
 * beforeOperation guard for every collection, applied only to HTTP calls (REST and GraphQL), never
 * to the Local API that the site and our own routes use:
 * - rate limits login, forgot-password and reset-password per IP (login lockout is off);
 * - rate limits anonymous reads per IP, and caps their `limit`, `pagination=false` and `depth`
 *   so one request cannot pull a whole table or a deep relationship graph.
 * Staff requests (logged in) keep the admin panel's own paging.
 * Counters live in Postgres outside the request transaction, so a refused call still counts.
 */
export const guardHttpApi: CollectionBeforeOperationHook = async ({ args, operation, overrideAccess, req }) => {
  if (req.payloadAPI === 'local') return args
  // Payload's internal calls with full access (the JWT strategy loading the logged-in user, hooks
  // using the Local API with this req) are not what the client asked for.
  if (overrideAccess) return args
  // Payload's own nested reads (relationship population, hooks calling the Local API with this
  // req) keep payloadAPI 'REST'. Only the request's first operation is charged and capped.
  if (req.context[GUARDED]) return args
  req.context[GUARDED] = true
  const ip = clientIp(req.headers)

  const authLimit = AUTH_LIMITS[operation]
  if (authLimit) {
    if (!(await hit(req.payload, authLimit, ip))) throw tooMany()
    return args
  }

  if (req.user || !READS.has(operation)) return args
  if (!(await hit(req.payload, LIMITS.publicApiIp, ip))) throw tooMany()

  const a = args as { limit?: number; pagination?: boolean; depth?: number }
  const limit = typeof a.limit === 'number' && a.limit > 0 ? Math.min(a.limit, PUBLIC_MAX_LIMIT) : PUBLIC_MAX_LIMIT
  const depth = typeof a.depth === 'number' && a.depth >= 0 ? Math.min(a.depth, PUBLIC_MAX_DEPTH) : PUBLIC_MAX_DEPTH
  return { ...args, limit, pagination: true, depth }
}

/** Add `guardHttpApi` in front of a collection's own beforeOperation hooks. */
export const withApiGuard = (c: CollectionConfig): CollectionConfig => ({
  ...c,
  hooks: { ...c.hooks, beforeOperation: [guardHttpApi, ...(c.hooks?.beforeOperation ?? [])] },
})
