import type { Metadata } from 'next'
import React from 'react'
import { RootDocument } from '@/site/components/RootDocument'
import { siteMetadata } from '@/site/meta'

export const metadata: Metadata = siteMetadata('en')

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RootDocument locale="en">{children}</RootDocument>
}
