/**
 * schema.org JSON-LD. "<" is escaped so text from the CMS (names, descriptions) cannot close the
 * script tag and inject markup.
 */
export const ldJson = (data: Record<string, unknown>): string => JSON.stringify(data).replace(/</g, '\\u003c')

export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />
}

export const breadcrumbLd = (items: { name: string; url: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
})
