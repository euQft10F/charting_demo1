import { ChevronDownIcon } from 'lucide-react'

import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { strategyColor } from '@/lib/colors'
import {
  MAX_STRATEGIES,
  addStrategy,
  removeStrategy,
  selectedStrategies,
  type StrategySlots,
} from '@/lib/strategies'

interface StrategiesFieldProps {
  id: string
  /** The Indices on offer as Strategies: every Index but the Benchmark. */
  indices: string[]
  slots: StrategySlots
  onChange: (slots: StrategySlots) => void
  /** Whether the last Strategy may be deselected too (when the Benchmark alone is a valid choice). */
  allowNone: boolean
  invalid: boolean
}

/** Multi-select dropdown of one to five Strategies, each marked with its slot colour. */
export function StrategiesField({ id, indices, slots, onChange, allowNone, invalid }: StrategiesFieldProps) {
  const selected = selectedStrategies(slots)
  const full = selected.length >= MAX_STRATEGIES
  const slotOf = (name: string) => selected.find((s) => s.name === name)?.slot

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        id={id}
        aria-invalid={invalid}
        className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-sm whitespace-nowrap transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30"
      >
        <span className="flex shrink-0 gap-0.5">
          {selected.map((s) => (
            <Swatch key={s.name} color={strategyColor(s.slot)} />
          ))}
        </span>
        <span className="truncate">
          {selected.length === 0 ? 'None' : selected[0].name}
          {selected.length > 1 && <span className="text-muted-foreground"> +{selected.length - 1}</span>}
        </span>
        <ChevronDownIcon className="ml-auto size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-auto min-w-(--radix-dropdown-menu-trigger-width)">
        <DropdownMenuLabel className="max-w-56 text-xs font-normal text-muted-foreground">
          {full
            ? `At most ${MAX_STRATEGIES} Strategies: deselect one to add another.`
            : `Up to ${MAX_STRATEGIES} Strategies`}
        </DropdownMenuLabel>
        {indices.map((name) => {
          const slot = slotOf(name)
          const checked = slot !== undefined
          const isLast = checked && selected.length === 1 && !allowNone
          return (
            <DropdownMenuCheckboxItem
              key={name}
              checked={checked}
              disabled={(!checked && full) || isLast}
              // Keep the menu open so several Strategies can be picked in one go.
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(c) => onChange(c ? addStrategy(slots, name) : removeStrategy(slots, name))}
            >
              <Swatch color={checked ? strategyColor(slot) : 'transparent'} />
              {name}
            </DropdownMenuCheckboxItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Swatch({ color }: { color: string }) {
  return <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
}
