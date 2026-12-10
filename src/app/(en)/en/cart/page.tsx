import { CartPage, cartMetadata } from '@/site/views/BookingPages'

export const metadata = cartMetadata('en')

export default function Page() {
  return <CartPage locale="en" />
}
