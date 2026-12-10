const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const MONTH_RE = /^\d{4}-\d{2}$/

export const isValidDay = (v: unknown): v is string =>
  typeof v === 'string' && DAY_RE.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v

export const validateDay = (v: unknown, { required = false } = {}): true | string => {
  if (v === undefined || v === null || v === '') return required ? 'Bắt buộc nhập ngày YYYY-MM-DD' : true
  return isValidDay(v) ? true : 'Ngày phải có dạng YYYY-MM-DD và là ngày hợp lệ'
}

export const validateMonth = (v: unknown): true | string =>
  typeof v === 'string' && MONTH_RE.test(v) && Number(v.slice(5)) >= 1 && Number(v.slice(5)) <= 12
    ? true
    : 'Tháng phải có dạng YYYY-MM'

export const validateTime = (v: unknown): true | string =>
  v === undefined || v === null || v === '' || (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v))
    ? true
    : 'Giờ phải có dạng HH:mm'
