import type { Access, FieldAccess } from 'payload'

type MaybeUser = { id?: number | string; role?: string } | null | undefined

export const isStaff: Access = ({ req: { user } }) => Boolean(user)
export const isAdmin: Access = ({ req: { user } }) => (user as MaybeUser)?.role === 'admin'
export const publicRead: Access = () => true

export const staffOnlyField: FieldAccess = ({ req: { user } }) => Boolean(user)

/** Admins manage everyone; staff may only read and edit themselves. */
export const adminOrSelf: Access = ({ req: { user } }) => {
  const u = user as MaybeUser
  if (!u) return false
  if (u.role === 'admin') return true
  return { id: { equals: u.id } }
}

/** Public sees only active products of active providers; staff see everything. */
export const activeProductRead =
  (providerField: string): Access =>
  ({ req: { user } }) =>
    user
      ? true
      : { and: [{ active: { equals: true } }, { [`${providerField}.active`]: { equals: true } }] }
