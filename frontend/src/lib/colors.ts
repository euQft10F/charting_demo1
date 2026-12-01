/** The single source of chart colours, shared by every chart and the legend. */
export const CHART_THEME = {
  /**
   * Strategy colours by slot: red, blue, amber, teal, violet. Checked with the dataviz palette
   * validator, but blue and violet are only borderline apart for colour-blind readers and amber is
   * below 3:1 contrast on white, so charts always show a legend.
   */
  strategies: ['#d0202e', '#257de0', '#e8a000', '#00a088', '#7a3fd0'],
  benchmark: '#8a8a8a',
  /** Drawdown Chart areas: the Benchmark grey, see-through so the Strategy can overlay it. */
  benchmarkFill: 'rgba(138, 138, 138, 0.4)',
  /** How see-through a Strategy's Drawdown Chart area is. */
  strategyFillOpacity: 0.3,
  /** Drawdown Periods Chart bands: the Benchmark grey, light enough to sit behind the Level lines. */
  periodBand: 'rgba(138, 138, 138, 0.22)',
  /** Cumulative Difference: shaded area, so kept light enough to sit behind the Level lines. */
  difference: '#3b82c4',
  differenceFill: 'rgba(59, 130, 196, 0.25)',
  background: '#ffffff',
  text: '#444444',
  grid: '#eeeeee',
  /** The bar charts' 0 line: the text colour, faded so it reads as an axis rather than data. */
  zeroLine: 'rgba(68, 68, 68, 0.4)',
}

/** The colour of the Strategy in `slot`, counted from 0. */
export const strategyColor = (slot: number) => CHART_THEME.strategies[slot]

/** A `#rrggbb` colour made see-through. */
export function withOpacity(hex: string, opacity: number) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${opacity})`
}
