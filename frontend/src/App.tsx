import { useState } from 'react'

import { ComparisonCard } from '@/cards/comparison-card'
import { DrawdownCard } from '@/cards/drawdown-card'
import { DrawdownPerformanceCard } from '@/cards/drawdown-performance-card'
import { DrawdownPeriodsCard } from '@/cards/drawdown-periods-card'
import { PerformanceBucketsCard } from '@/cards/performance-buckets-card'
import { UploaderCard } from '@/cards/uploader-card'
import { Spinner } from '@/components/ui/spinner'
import { DEFAULT_AXIS_SIDE, type AxisSide } from '@/lib/axis-side'
import { useIndices } from '@/lib/queries'
import type { UploadRoles } from '@/lib/window-selection'

export default function App() {
  const indices = useIndices()
  // One Axis Side for every chart; not persisted, so it resets on reload.
  const [axisSide, setAxisSide] = useState<AxisSide>(DEFAULT_AXIS_SIDE)
  const [shownUpload, setShownUpload] = useState<UploadRoles | null>(null)

  return (
    <div className="min-h-svh">
      <header className="border-b-4 border-primary bg-card px-6 py-4">
        <h1 className="text-xl font-semibold">
          Performance <span className="text-primary">Charting</span>
        </h1>
        <p className="text-sm text-muted-foreground">
          Compare up to five Strategies against a Benchmark over any Window.
        </p>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-6">
        {/* A failed reload keeps the page, and with it any upload still being put together. */}
        {indices.data ? (
          <>
            <ComparisonCard
              indices={indices.data.indices}
              axisSide={axisSide}
              shownUpload={shownUpload}
              onAxisSideChange={setAxisSide}
            />
            <DrawdownCard indices={indices.data.indices} axisSide={axisSide} shownUpload={shownUpload} />
            <DrawdownPeriodsCard indices={indices.data.indices} axisSide={axisSide} shownUpload={shownUpload} />
            <PerformanceBucketsCard indices={indices.data.indices} axisSide={axisSide} shownUpload={shownUpload} />
            <DrawdownPerformanceCard indices={indices.data.indices} axisSide={axisSide} shownUpload={shownUpload} />
            <UploaderCard
              takenNames={indices.data.indices.map((i) => i.name)}
              // Copied, so that showing the same upload again applies it again.
              onShowInCharts={(upload) => setShownUpload([...upload])}
            />
          </>
        ) : indices.isError ? (
          <p className="text-destructive">Could not reach the backend: {indices.error.message}</p>
        ) : (
          <div className="flex justify-center p-12">
            <Spinner className="size-8 text-primary" />
          </div>
        )}
      </main>
    </div>
  )
}
