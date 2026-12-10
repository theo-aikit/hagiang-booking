'use client'
import { useEffect, useRef } from 'react'

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  remove: (id: string) => void
  reset: (id?: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading: Promise<void> | null = null
const load = () =>
  (loading ??= new Promise<void>((resolve, reject) => {
    if (window.turnstile) return resolve()
    const s = document.createElement('script')
    s.src = SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error('turnstile failed to load'))
    }
    document.head.appendChild(s)
  }))

/**
 * Cloudflare Turnstile, rendered explicitly so it also appears after client-side navigation.
 * The token lands in the form as the hidden input `cf-turnstile-response`.
 */
export function Turnstile({ siteKey, locale, action }: { siteKey: string; locale: string; action: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id: string | undefined
    let gone = false
    load()
      .then(() => {
        if (!gone && ref.current && window.turnstile) id = window.turnstile.render(ref.current, { sitekey: siteKey, action, language: locale })
      })
      .catch(() => undefined)
    return () => {
      gone = true
      if (id) window.turnstile?.remove(id)
    }
  }, [siteKey, locale, action])
  return <div ref={ref} />
}
