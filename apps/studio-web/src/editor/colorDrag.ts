import type { DragEvent } from 'react'

/** Payload the canvas drop handler reads to bucket-fill. */
export function setColorDragData(event: DragEvent, hex: string): void {
  const trimmed = hex.trim().toLowerCase()
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
  const value = withHash.slice(0, 7)
  event.dataTransfer.setData('text/plain', value)
  event.dataTransfer.effectAllowed = 'copy'
}
