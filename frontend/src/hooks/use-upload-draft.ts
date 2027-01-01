import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { useUploadIndices } from '@/lib/queries'
import {
  addSource,
  createDraft,
  MAX_SOURCES,
  removeSource,
  renameColumn,
  setDateOrder,
  setRole,
  toUploadedIndices,
  withTakenNames,
  type DateOrder,
  type SourceInput,
  type UploadDraft,
  type UploadMessage,
  type UploadRole,
} from '@/lib/upload-draft'
import { checkFiles } from '@/lib/upload-files'

const SAMPLE_FILE = 'strategies-and-benchmark.csv'

export type UploadStatus = 'editing' | 'submitting' | 'submitted'

/**
 * An upload from first file to submission: the draft, the actions on it and where it stands. The
 * draft can only be changed while `status` is `editing`. A failed submission keeps the draft.
 * `takenNames` are those of the Indices there are now.
 */
export function useUploadDraft(takenNames: string[]) {
  const [draft, setDraft] = useState(() => createDraft(takenNames))
  // The draft as last set, for files that finish reading after it has changed.
  const latest = useRef(draft)
  const [fileErrors, setFileErrors] = useState<UploadMessage[]>([])
  const [pendingReads, setPendingReads] = useState(0)
  const submission = useUploadIndices()
  const status: UploadStatus = submission.isPending ? 'submitting' : submission.isSuccess ? 'submitted' : 'editing'
  const isReading = pendingReads > 0

  const update = (next: UploadDraft) => {
    latest.current = next
    setDraft(next)
  }

  /** Takes away why the last submission failed, once the draft is changed. */
  const clearSubmitError = () => {
    if (submission.isError) submission.reset()
  }

  const edit = (change: (draft: UploadDraft) => UploadDraft) => {
    if (status !== 'editing') return
    clearSubmitError()
    update(change(latest.current))
  }

  // Names can be taken while the draft is open. Not rechecked after submitting, when they are the draft's own.
  const recheckNames = useEffectEvent(() => update(withTakenNames(latest.current, takenNames)))
  useEffect(() => {
    if (status === 'editing') recheckNames()
  }, [takenNames, status])

  /** Adds a source; gives why it was refused, or null. */
  const add = (input: SourceInput) => {
    const result = addSource(latest.current, input)
    if (!result.ok) return result.error
    clearSubmitError()
    update(result.draft)
    return null
  }

  /** Reads and adds named texts, in order; the errors replace those of the last attempt. */
  const addTexts = async (pending: { name: string; text: Promise<string> }[], refusals: string[]) => {
    if (status !== 'editing') return
    setPendingReads((n) => n + 1)
    const texts = await Promise.allSettled(pending.map((p) => p.text))
    const failures = texts.flatMap((text, i) => {
      const { name } = pending[i]
      const error =
        text.status === 'fulfilled' ? add({ kind: 'file', name, text: text.value }) : 'The file could not be opened.'
      return error === null ? [] : [`${name}: ${error}`]
    })
    setFileErrors([...refusals, ...failures].map((text) => ({ text })))
    setPendingReads((n) => n - 1)
  }

  return {
    draft,
    /** From the last attempt to add files or the sample data. */
    fileErrors,
    /** Files are being read; submitting has to wait. */
    isReading,
    status,
    /** Why the last submission failed; null once the draft has changed since. */
    submitError: submission.error?.message ?? null,

    /** Adds the files fit to read; why the others were refused goes to `fileErrors`. */
    addFiles: (chosen: File[]) => {
      const { files, refusals } = checkFiles(chosen, MAX_SOURCES - latest.current.sources.length)
      const pending = files.map((file) => ({ name: file.name, text: file.text() }))
      return addTexts(pending, refusals)
    },
    /** Adds pasted or typed text; gives why it could not be read, or null once added. */
    addPaste: (text: string): string | null => (status === 'editing' ? add({ kind: 'paste', text }) : null),
    loadSample: () => {
      const text = fetch(`${import.meta.env.BASE_URL}samples/${SAMPLE_FILE}`).then((res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`)
        return res.text()
      })
      return addTexts([{ name: SAMPLE_FILE, text }], [])
    },
    removeSource: (sourceId: string) => {
      edit((d) => removeSource(d, sourceId))
      // They may no longer hold, such as there being too many sources.
      setFileErrors([])
    },
    renameColumn: (columnId: string, name: string) => edit((d) => renameColumn(d, columnId, name)),
    setRole: (columnId: string, role: UploadRole) => edit((d) => setRole(d, columnId, role)),
    setDateOrder: (sourceId: string, order: DateOrder) => edit((d) => setDateOrder(d, sourceId, order)),

    /** Does nothing while something blocks. */
    submit: () => {
      if (status !== 'editing' || isReading || !draft.canSubmit) return
      submission.mutate(toUploadedIndices(draft))
    },
    /** Back to an empty draft. */
    reset: () => {
      update(createDraft(takenNames))
      setFileErrors([])
      submission.reset()
    },
  }
}
