'use client'
import * as React from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { DayPicker, getDefaultClassNames } from 'react-day-picker'

import { cn } from '@/site/utils'
import { buttonVariants } from './button'

// shadcn/ui calendar (new-york, Tailwind v4, react-day-picker v9), copied in by hand.

function Calendar({ className, classNames, showOutsideDays = true, ...props }: React.ComponentProps<typeof DayPicker>) {
  const d = getDefaultClassNames()
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('bg-card p-2 [--cell-size:2.125rem] min-[400px]:p-3 min-[400px]:[--cell-size:2.5rem]', className)}
      classNames={{
        root: cn('w-fit', d.root),
        months: cn('relative flex flex-col gap-4 sm:flex-row', d.months),
        month: cn('flex w-full flex-col gap-3', d.month),
        nav: cn('absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1', d.nav),
        button_previous: cn(buttonVariants({ variant: 'ghost' }), 'size-(--cell-size) p-0 aria-disabled:opacity-40', d.button_previous),
        button_next: cn(buttonVariants({ variant: 'ghost' }), 'size-(--cell-size) p-0 aria-disabled:opacity-40', d.button_next),
        month_caption: cn('flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)', d.month_caption),
        caption_label: cn('font-bold select-none', d.caption_label),
        month_grid: 'w-full border-collapse',
        weekdays: cn('flex', d.weekdays),
        weekday: cn('flex-1 rounded-md text-[0.8rem] font-normal text-muted-foreground select-none', d.weekday),
        week: cn('mt-1 flex w-full', d.week),
        day: cn('relative aspect-square size-(--cell-size) p-0 text-center select-none', d.day),
        day_button: cn(
          'grid size-(--cell-size) place-items-center rounded-md text-base outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring',
          d.day_button,
        ),
        range_start: cn('rounded-l-md bg-indigo-tint [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary', d.range_start),
        range_middle: cn('rounded-none bg-indigo-tint [&>button]:rounded-none', d.range_middle),
        range_end: cn('rounded-r-md bg-indigo-tint [&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary', d.range_end),
        selected: cn('[&>button]:font-bold', d.selected),
        today: cn('[&>button]:underline [&>button]:decoration-highlight [&>button]:decoration-2 [&>button]:underline-offset-4', d.today),
        outside: cn('text-muted-foreground opacity-60', d.outside),
        disabled: cn('text-muted-foreground opacity-40 [&>button]:hover:bg-transparent', d.disabled),
        hidden: cn('invisible', d.hidden),
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: c, ...p }) =>
          orientation === 'left' ? <ChevronLeftIcon className={cn('size-5', c)} {...p} /> : <ChevronRightIcon className={cn('size-5', c)} {...p} />,
      }}
      {...props}
    />
  )
}

export { Calendar }
