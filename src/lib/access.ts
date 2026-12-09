import type { Access } from 'payload'

export const isStaff: Access = ({ req: { user } }) => Boolean(user)
export const isAdmin: Access = ({ req: { user } }) =>
  Boolean(user && (user as { role?: string }).role === 'admin')
export const publicRead: Access = () => true
