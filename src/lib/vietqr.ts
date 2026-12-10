/**
 * VietQR (NAPAS 247) payload, built locally so no third-party QR service sees the partner's
 * account or the booking code. Format: EMVCo merchant-presented QR, tag 38 = NAPAS.
 */
const tlv = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as EMVCo requires for tag 63. */
export const crc16 = (s: string): string => {
  let crc = 0xffff
  for (const byte of Buffer.from(s, 'utf8')) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** Transfer note: ASCII letters, digits and spaces only, at most 25 characters (bank apps strip the rest). */
export const transferNote = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .slice(0, 25)

export const vietQrPayload = ({ bin, account, amount, note }: { bin: string; account: string; amount: number; note: string }): string => {
  if (!/^\d{6}$/.test(bin)) throw new Error('bank BIN must be 6 digits')
  if (!/^[0-9A-Za-z]{1,19}$/.test(account)) throw new Error('account number must be 1-19 letters or digits')
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('amount must be a positive whole number of VND')
  const merchant = tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', account)) + tlv('02', 'QRIBFTTA')
  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv('38', merchant) +
    tlv('53', '704') +
    tlv('54', String(amount)) +
    tlv('58', 'VN') +
    tlv('62', tlv('08', transferNote(note))) +
    '6304'
  return body + crc16(body)
}

/** Common bank BINs, for showing a bank name next to the account. Unknown BINs show the BIN. */
export const BANK_NAMES: Record<string, string> = {
  '970436': 'Vietcombank',
  '970415': 'VietinBank',
  '970418': 'BIDV',
  '970405': 'Agribank',
  '970407': 'Techcombank',
  '970422': 'MB Bank',
  '970416': 'ACB',
  '970432': 'VPBank',
  '970423': 'TPBank',
  '970403': 'Sacombank',
}
