import { LookupPage, lookupMetadata } from '@/site/views/BookingPages'

export const metadata = lookupMetadata('en')

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function Page({ searchParams }: Props) {
  const code = (await searchParams).code
  return <LookupPage locale="en" code={typeof code === 'string' ? code.slice(0, 20) : undefined} />
}
