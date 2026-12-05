import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { addStrategy, MAX_STRATEGIES, selectedStrategies, type StrategySlots } from '@/lib/strategies'
import { DEFAULT_PRESET, WINDOW_CHOICES, resolveWindow, type DateRange } from '@/lib/window'

const DEFAULT_BENCHMARK = 'Alpha Equity'
const DEFAULT_STRATEGIES: StrategySlots = addStrategy(Array(MAX_STRATEGIES).fill(null), 'Gamma Momentum')

/** The Strategies by slot, which may all be free. */
const strategySlots = z.array(z.string().nullable()).length(MAX_STRATEGIES)

/** The fields of every chart card's form: Benchmark, Strategies and Window. */
const windowShape = {
  benchmark: z.string().min(1, 'Choose a Benchmark'),
  strategies: strategySlots.refine((slots) => slots.some((s) => s !== null), 'Choose a Strategy'),
  preset: z.enum(WINDOW_CHOICES),
  start: z.string(),
  end: z.string(),
}

export type WindowValues = z.infer<z.ZodObject<typeof windowShape>>

/** Validates the Custom Window against the available history. */
function refineWindow(available: DateRange) {
  return (v: WindowValues, ctx: z.RefinementCtx) => {
    if (v.preset !== 'Custom') return
    const issue = (path: 'start' | 'end', message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message })
    if (!v.start) issue('start', 'Choose a start date')
    if (!v.end) issue('end', 'Choose an end date')
    if (!v.start || !v.end) return
    if (v.start >= v.end) issue('end', 'End must be after start')
    if (v.start < available.start) issue('start', `History starts ${available.start}`)
    if (v.end > available.end) issue('end', `History ends ${available.end}`)
  }
}

function defaultWindowValues(available: DateRange): WindowValues {
  return {
    benchmark: DEFAULT_BENCHMARK,
    strategies: DEFAULT_STRATEGIES,
    preset: DEFAULT_PRESET,
    start: available.start,
    end: available.end,
  }
}

/**
 * The last valid form values: charts keep showing the previous valid selection while the
 * user is midway through editing (e.g. an invalid Custom Window).
 */
function useAppliedValues<S extends z.ZodType>(schema: S, values: unknown): z.infer<S> {
  const parsed = schema.safeParse(values)
  const [applied, setApplied] = useState<z.infer<S>>(() => schema.parse(values))
  if (parsed.success && JSON.stringify(parsed.data) !== JSON.stringify(applied)) {
    setApplied(parsed.data)
  }
  return applied
}

/**
 * The Benchmark, Strategies and Window form every chart card starts from: its `control`, and from the
 * last valid selection the Benchmark, the Strategies (and their names) in slot order, and the Window
 * resolved to concrete dates.
 *
 * With `optionalBenchmark`, the Benchmark may be None, stored as an empty string.
 */
export function useWindowForm(available: DateRange, { optionalBenchmark = false } = {}) {
  const shape = optionalBenchmark ? { ...windowShape, benchmark: z.string() } : windowShape
  const schema = z.object(shape).superRefine(refineWindow(available))
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: defaultWindowValues(available),
    mode: 'onChange',
  })
  const values = useWatch({ control: form.control })
  const applied = useAppliedValues(schema, values)
  const strategies = selectedStrategies(applied.strategies)
  const strategyNames = strategies.map((s) => s.name)
  const range = resolveWindow(applied, available)
  return { control: form.control, benchmark: applied.benchmark, strategies, strategyNames, range }
}
