'use client'
import { usePathname } from 'next/navigation'
import type { Locale } from '../i18n'

/** Same page in the other language. A plain <a>: vi and en are separate root layouts, so this is a full load. */
export function LangSwitch({ to, label }: { to: Locale; label: string }) {
  const path = usePathname() || '/'
  const bare = path === '/en' ? '/' : path.startsWith('/en/') ? path.slice(3) : path
  const target = to === 'en' ? (bare === '/' ? '/en' : `/en${bare}`) : bare
  return (
    <a href={target} hrefLang={to} lang={to} className="rounded-full border border-white/50 px-3 py-0.5 text-sm font-medium no-underline hover:bg-white/10">
      {label}
    </a>
  )
}
