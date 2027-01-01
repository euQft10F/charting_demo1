import { useState, type DragEvent } from 'react'

/** Takes the files chosen or dropped together. */
export type FileReceiver = (files: File[]) => void

/** Other things can be dragged too, such as selected text; those are left alone. */
const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files')

/**
 * Makes an element take dropped files: spread `dropProps` on it. While `receiver` is null, files are
 * refused, without the browser opening them.
 */
export function useFileDrop(receiver: FileReceiver | null) {
  const [isFileOver, setIsFileOver] = useState(false)

  return {
    isFileOver,
    dropProps: {
      onDragOver: (e: DragEvent) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = receiver ? 'copy' : 'none'
        setIsFileOver(receiver !== null)
      },
      onDragLeave: (e: DragEvent) => {
        // Moving onto a child also leaves the area itself.
        const isInside = e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)
        if (!isInside) setIsFileOver(false)
      },
      onDrop: (e: DragEvent) => {
        setIsFileOver(false)
        if (!hasFiles(e)) return
        e.preventDefault()
        receiver?.([...e.dataTransfer.files])
      },
    },
  }
}
