'use client'
import React, { useState } from 'react'

const previousMonthVN = () => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
  const [y, m] = today.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** Above the statements list: build or refresh the statements for one month from completed bookings. */
export function GenerateStatements() {
  const [month, setMonth] = useState(previousMonthVN)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    setMsg('')
    try {
      const res = await fetch('/api/commission-statements/generate', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ month }),
      })
      const r = await res.json()
      if (!res.ok) setMsg(r.error ?? 'Lỗi')
      else {
        const note = `Tạo mới ${r.created}, cập nhật ${r.updated}, giữ nguyên ${r.skipped} (đã gửi hoặc đã thu).`
        if (r.changed > 0)
          setMsg(`${note} Chú ý: ${r.changed} bảng kê đã gửi không còn khớp đơn hoàn thành (ví dụ đơn hoàn thành muộn). Kiểm tra và lập bảng kê bổ sung.`)
        else {
          setMsg(`${note} Đang tải lại…`)
          window.location.reload()
        }
      }
    } catch {
      setMsg('Không kết nối được')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="gutter--left gutter--right" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: 12, margin: '0 0 24px' }}>
      <label style={{ display: 'grid', gap: 4 }}>
        <span>Tháng (theo ngày nhận phòng / ngày đi của đơn đã hoàn thành)</span>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ padding: '8px 10px' }} />
      </label>
      <button type="button" className="btn btn--style-primary btn--size-medium" disabled={busy || !month} onClick={run} style={{ margin: 0 }}>
        Tạo / cập nhật bảng kê
      </button>
      {msg && <p role="status" style={{ margin: 0 }}>{msg}</p>}
    </div>
  )
}
