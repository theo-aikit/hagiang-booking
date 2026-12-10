'use client'
import { useDocumentInfo } from '@payloadcms/ui'
import React from 'react'

/** Download link for the statement's per-line CSV (shown once the statement is saved). */
export function StatementCsvLink() {
  const { id } = useDocumentInfo()
  if (!id) return null
  return (
    <p style={{ margin: '12px 0' }}>
      <a href={`/api/commission-statements/${id}/csv`} download>
        Tải CSV chi tiết từng dòng
      </a>
    </p>
  )
}
