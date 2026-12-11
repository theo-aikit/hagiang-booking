import type { Metadata } from 'next'
import { privacyPath, type Locale } from '../i18n'
import { pageOpenGraph, pairAlternates } from '../meta'
import { privacyText } from '../privacyText'

export const privacyMetadata = (locale: Locale): Metadata => {
  const p = privacyText(locale)
  return {
    title: p.title,
    description: p.intro.slice(0, 160),
    alternates: pairAlternates(locale, privacyPath('vi'), privacyPath('en')),
    openGraph: pageOpenGraph(locale, { title: p.title, url: privacyPath(locale) }),
  }
}

export function PrivacyPage({ locale }: { locale: Locale }) {
  const p = privacyText(locale)
  return (
    <article className="wrap max-w-3xl py-10">
      <h1 className="mb-2 text-3xl font-extrabold tracking-tight">{p.title}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{p.updated}</p>
      <p className="mb-8">{p.intro}</p>
      {p.sections.map((s) => (
        <section key={s.title} className="mb-8">
          <h2 className="mb-3 text-xl font-bold">{s.title}</h2>
          {s.items && (
            <ul className="mb-3 list-disc space-y-1.5 pl-5">
              {s.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
          {s.paragraphs?.map((x) => (
            <p key={x} className="mb-3">{x}</p>
          ))}
        </section>
      ))}
    </article>
  )
}
