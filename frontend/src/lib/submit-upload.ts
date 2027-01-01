import type { UploadedIndex } from '@/lib/upload-draft'

const MOCK_DELAY_MS = 800

/** Submits an upload. A mock that sends nothing and always succeeds, until the backend accepts uploads. */
export function submitUpload(_indices: UploadedIndex[]): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS))
}
