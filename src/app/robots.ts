import type { MetadataRoute } from 'next'
import { absolute, indexable } from '@/site/meta'

export const dynamic = 'force-dynamic'

/** Production: everything public except admin, API and the guest's own cart/lookup pages. Previews: nothing. */
export default function robots(): MetadataRoute.Robots {
  if (!indexable()) return { rules: { userAgent: '*', disallow: '/' } }
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/gio-hang', '/tra-cuu', '/en/cart', '/en/lookup'],
    },
    sitemap: absolute('/sitemap.xml'),
  }
}
