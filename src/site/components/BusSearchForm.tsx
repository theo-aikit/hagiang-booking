import { addDays, todayVN } from '@/lib/days'
import { INVENTORY_WINDOW_DAYS } from '@/lib/inventory'
import { MAX_PERSONS, type BusSearch } from '../busSearch'
import { kindLabel, t, type Locale } from '../i18n'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

const selectCls =
  'h-11 w-full min-w-0 rounded-md border border-input bg-card px-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring'

/** GET form shared by the bus list and bus detail pages. Works without JavaScript. */
export function BusSearchForm({
  locale,
  s,
  action,
  kinds,
  showSort = false,
  compact = false,
}: {
  locale: Locale
  s: BusSearch
  action: string
  kinds: string[]
  showSort?: boolean
  compact?: boolean
}) {
  const b = t(locale).bus
  const today = todayVN()
  const last = addDays(today, INVENTORY_WINDOW_DAYS - 1)
  return (
    <form method="get" action={action} className={compact ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6'}>
      <fieldset className="col-span-2 grid min-w-0 gap-1.5">
        <legend className="mb-1.5 text-sm font-bold">{b.tripType}</legend>
        <div className="flex h-11 items-center gap-4">
          {(['one_way', 'round_trip'] as const).map((v) => (
            <label key={v} className="flex items-center gap-2 text-sm">
              <input type="radio" name="trip" value={v} defaultChecked={s.trip === v} className="size-4 accent-primary" />
              {v === 'one_way' ? b.oneWay : b.roundTrip}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="col-span-2 grid min-w-0 gap-1.5">
        <Label htmlFor="dir">{b.direction}</Label>
        <select id="dir" name="dir" defaultValue={s.dir} className={selectCls}>
          <option value="outbound">{b.outbound}</option>
          <option value="return">{b.returnDir}</option>
        </select>
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="day">{b.departDay}</Label>
        <Input id="day" type="date" name="day" min={today} max={last} defaultValue={s.day} required className="px-2" />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="ret">{b.returnDay}</Label>
        <Input id="ret" type="date" name="ret" min={addDays(s.day, 1)} max={last} defaultValue={s.ret} className="px-2" />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="n">{b.persons}</Label>
        <Input id="n" type="number" name="n" min={1} max={MAX_PERSONS} defaultValue={s.n} inputMode="numeric" />
      </div>
      <div className="grid min-w-0 gap-1.5">
        <Label htmlFor="kind">{b.cabinKind}</Label>
        <select id="kind" name="kind" defaultValue={s.kind ?? ''} className={selectCls}>
          <option value="">{b.allKinds}</option>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {kindLabel(locale, k)}
            </option>
          ))}
        </select>
      </div>
      {showSort && (
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="sort">{b.sort}</Label>
          <select id="sort" name="sort" defaultValue={s.sort} className={selectCls}>
            <option value="time">{b.sortTime}</option>
            <option value="price">{b.sortPrice}</option>
          </select>
        </div>
      )}
      <Button type="submit" className={compact ? 'col-span-2' : 'col-span-2 self-end md:col-span-1 lg:col-span-3'}>
        {b.search}
      </Button>
    </form>
  )
}
