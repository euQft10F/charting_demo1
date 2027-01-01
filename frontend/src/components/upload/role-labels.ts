import type { UploadRole } from '@/lib/upload-draft'

export const ROLE_LABELS: Record<UploadRole, string> = {
  benchmark: 'Benchmark',
  strategy: 'Strategy',
  excluded: 'Excluded',
}
