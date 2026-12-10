import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { formatVND, href, t, type Locale } from '../i18n'
import { getLoopAreas, listHomestays, type Area, type HomestayCard } from '../data'
import { alternates, firstParam } from '../meta'
import { KarstMark } from '../components/RootDocument'

type SP = Record<string, string | string[] | undefined>

export const homestayListMetadata = (locale: Locale): Metadata => ({
  title: t(locale).homestays,
  alternates: alternates(locale, '/'),
})

export async function HomestayListPage({ locale, searchParams }: { locale: Locale; searchParams: SP }) {
  const d = t(locale)
  const areas = await getLoopAreas(locale)
  const wanted = firstParam(searchParams.area)
  const area = areas.find((a) => a.code === wanted)?.code
  const homestays = await listHomestays(locale, area)
  const areaName = (code?: string | null) => areas.find((a) => a.code === code)?.name

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <h1 className="hero__title">{d.tagline}</h1>
        </div>
      </section>
      <LoopStrip locale={locale} areas={areas} current={area} />

      <section className="wrap listing" aria-labelledby="listing-title">
        <h2 id="listing-title" className="section-title">
          {area ? `${d.homestays}: ${areaName(area)}` : d.homestays}
        </h2>
        {homestays.length === 0 ? (
          <div className="empty">
            <p>{d.noHomestays}</p>
            <Link className="button" href={href(locale)}>
              {d.seeAll}
            </Link>
          </div>
        ) : (
          <ul className="stay-list">
            {homestays.map((h) => (
              <StayRow key={h.id} h={h} locale={locale} areaName={areaName(h.area)} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** The loop as a route line; each stop filters the list. */
function LoopStrip({ locale, areas, current }: { locale: Locale; areas: Area[]; current?: string }) {
  const d = t(locale)
  if (!areas.length) return null
  return (
    <nav className="loop" aria-label={d.loopTitle}>
      <div className="wrap">
        <p className="loop__title">{d.loopTitle}</p>
        <ol className="loop__stops">
          <li>
            <Link href={href(locale)} aria-current={!current ? 'page' : undefined} className="loop__stop loop__stop--all">
              {d.allAreas}
            </Link>
          </li>
          {areas.map((a) => (
            <li key={a.code}>
              <Link
                href={`${href(locale)}?area=${encodeURIComponent(a.code)}`}
                aria-current={current === a.code ? 'page' : undefined}
                className="loop__stop"
              >
                <span className="loop__dot" aria-hidden="true" />
                {a.name}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  )
}

function StayRow({ h, locale, areaName }: { h: HomestayCard; locale: Locale; areaName?: string }) {
  const d = t(locale)
  const link = href(locale, `/homestay/${h.slug}`)
  return (
    <li className="stay-row">
      <Link href={link} className="stay-row__media" tabIndex={-1} aria-hidden="true">
        {h.image?.url ? (
          <Image src={h.image.url} alt="" fill sizes="(max-width: 700px) 100vw, 320px" />
        ) : (
          <Placeholder label={areaName} />
        )}
      </Link>
      <div className="stay-row__body">
        {areaName && <p className="stay-row__area">{areaName}</p>}
        <h3 className="stay-row__name">
          <Link href={link}>{h.name}</Link>
        </h3>
        {h.shortDescription && <p className="stay-row__desc">{h.shortDescription}</p>}
        <p className="stay-row__meta">
          {h.maxCapacity > 0 && <span>{d.guests(h.maxCapacity)}</span>}
          {h.isDemo && <span className="badge">{d.demo}</span>}
        </p>
      </div>
      {h.fromPrice !== undefined && (
        <p className="stay-row__price">
          <span className="stay-row__from">{d.from}</span>
          <strong>{formatVND(h.fromPrice, locale)}</strong>
          <span className="stay-row__unit">{d.perNight}</span>
        </p>
      )}
    </li>
  )
}

export function Placeholder({ label }: { label?: string }) {
  return (
    <div className="placeholder">
      <KarstMark className="placeholder__mark" />
      {label && <span>{label}</span>}
    </div>
  )
}
