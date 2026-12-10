/**
 * Phone numbers as guests type them: "0912 345 678", "+84 912-345-678", "+44 7700 900123".
 * Vietnamese numbers are stored in the national form (0xxxxxxxxx) so lookups match however
 * the guest typed them; other countries keep their + prefix.
 */
export const normalizePhone = (raw: unknown): string | null => {
  if (typeof raw !== 'string' || raw.length > 40) return null
  let s = raw.trim().replace(/[\s.\-()]/g, '')
  if (s.startsWith('00')) s = `+${s.slice(2)}`
  if (s.startsWith('+84')) s = `0${s.slice(3)}`
  else if (/^84\d{9}$/.test(s)) s = `0${s.slice(2)}`
  if (/^0\d{9,10}$/.test(s)) return s
  if (/^\+[1-9]\d{6,14}$/.test(s)) return s
  return null
}
