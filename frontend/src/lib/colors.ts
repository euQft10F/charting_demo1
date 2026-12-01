const BENCHMARK = '#8a8a8a'
const DIFFERENCE = '#3b82c4'
const TEXT = '#444444'

/** The single source of chart colours, shared by every chart and the legend. */
export const CHART_THEME = {
  /**
   * Strategy colours by slot: red, blue, amber, teal, violet. Checked with the dataviz palette
   * validator, but blue and violet are only borderline apart for colour-blind readers and amber is
   * below 3:1 contrast on white, so charts always show a legend.
   */
  strategies: ['#d0202e', '#257de0', '#e8a000', '#00a088', '#7a3fd0'],
  benchmark: BENCHMARK,
  /** Drawdown Chart areas: the Benchmark grey, see-through so the Strategy can overlay it. */
  benchmarkFill: withOpacity(BENCHMARK, 0.4),
  /** How see-through a Strategy's Drawdown Chart area is. */
  strategyFillOpacity: 0.3,
  /** Drawdown Periods Chart bands: the Benchmark grey, light enough to sit behind the Level lines. */
  periodBand: withOpacity(BENCHMARK, 0.22),
  /** Cumulative Difference: shaded area, so kept light enough to sit behind the Level lines. */
  difference: DIFFERENCE,
  differenceFill: withOpacity(DIFFERENCE, 0.25),
  background: '#ffffff',
  text: TEXT,
  grid: '#eeeeee',
  /** The bar charts' 0 line: the text colour, faded so it reads as an axis rather than data. */
  zeroLine: withOpacity(TEXT, 0.4),
}

/** The colour of the Strategy in `slot`, counted from 0. */
export const strategyColor = (slot: number) => CHART_THEME.strategies[slot]

/** A `#rrggbb` colour made see-through. */
export function withOpacity(hex: string, opacity: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${opacity})`
}
