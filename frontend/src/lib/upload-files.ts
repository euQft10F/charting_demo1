import { MAX_SOURCE_BYTES, TOO_LARGE, TOO_MANY_SOURCES } from '@/lib/upload-draft'

export const FILE_EXTENSIONS = ['.csv', '.txt', '.tsv']

/** Splits files chosen together into those fit to read, and why each of the others was refused. */
export function checkFiles(chosen: File[], freeSources: number): { files: File[]; refusals: string[] } {
  const files: File[] = []
  const refusals: string[] = []
  for (const file of chosen) {
    if (!FILE_EXTENSIONS.some((extension) => file.name.toLowerCase().endsWith(extension))) {
      refusals.push(`${file.name}: Only ${FILE_EXTENSIONS.join(', ')} files can be read.`)
    } else if (file.size > MAX_SOURCE_BYTES) {
      refusals.push(`${file.name}: ${TOO_LARGE}`)
    } else if (files.length >= freeSources) {
      refusals.push(`${file.name}: ${TOO_MANY_SOURCES}`)
    } else {
      files.push(file)
    }
  }
  return { files, refusals }
}
