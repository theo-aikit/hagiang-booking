import type React from 'react'
import type { JSXConvertersFunction } from '@payloadcms/richtext-lexical/react'
import { safeHref, tocHeading } from '../guides'

/**
 * Headings get the ids the table of contents links to (same test as headingsOf, so the n-th listed
 * heading gets the n-th id). h1 is shown as h2: the page title is the only h1. Links keep only safe schemes.
 */
export const guideConverters =
  (ids: string[]): JSXConvertersFunction =>
  ({ defaultConverters }) => {
    let i = 0
    const safe = <T extends { fields: { url?: string | null } }>(node: T): T => ({ ...node, fields: { ...node.fields, url: safeHref(node.fields.url) } })
    return {
      ...defaultConverters,
      heading: ({ node, nodesToJSX }) => {
        const Tag = (node.tag === 'h1' ? 'h2' : node.tag) as 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
        const id = tocHeading(node as never) ? ids[i++] : undefined
        return (
          <Tag id={id} className="scroll-mt-6">
            {nodesToJSX({ nodes: node.children })}
          </Tag>
        )
      },
      link: (args) => (defaultConverters.link as (a: typeof args) => React.ReactNode)({ ...args, node: safe(args.node) }),
      autolink: (args) => (defaultConverters.autolink as (a: typeof args) => React.ReactNode)({ ...args, node: safe(args.node) }),
    }
  }
