'use client'
import { usePathname } from 'next/navigation'
import { switchPath, type Locale } from '../i18n'

/** Same page in the other language. A plain <a>: vi and en are separate root layouts, so this is a full load. */
export function LangSwitch({ to, label }: { to: Locale; label: string }) {
  const path = usePathname() || '/'
  return (
    <a href={switchPath(path, to)} hrefLang={to} lang={to} className="rounded-full border border-white/50 px-3 py-0.5 text-sm font-medium no-underline hover:bg-white/10">
      {label}
    </a>
  )
}
