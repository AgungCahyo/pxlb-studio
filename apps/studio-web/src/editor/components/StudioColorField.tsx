import { useEffect, useRef, useState } from 'react'
import { setColorDragData } from '../colorDrag'
import { ColorPickerModal } from './ColorPickerModal'

let nextAnchorSeq = 0
let activeFieldId: string | null = null
const activeFieldListeners = new Set<(id: string | null) => void>()

function publishActiveField(id: string | null): void {
  activeFieldId = id
  for (const listener of activeFieldListeners) {
    listener(id)
  }
}

export function closeActiveColorFields(): void {
  if (activeFieldId !== null) {
    publishActiveField(null)
  }
}

export function onAnyColorFieldOpen(listener: () => void): () => void {
  const wrapped = (id: string | null) => {
    if (id !== null) listener()
  }
  activeFieldListeners.add(wrapped)
  return () => {
    activeFieldListeners.delete(wrapped)
  }
}

export function StudioColorField({
  label,
  value,
  onChange,
  paletteColors = [],
  recentColors = [],
  testId,
  onOpenChange,
}: {
  readonly label: string
  readonly value: string
  readonly onChange: (hex: string) => void
  readonly paletteColors?: readonly string[]
  readonly recentColors?: readonly string[]
  readonly testId?: string
  readonly onOpenChange?: (open: boolean) => void
}) {
  const fieldIdRef = useRef<string | null>(null)
  if (fieldIdRef.current === null) {
    nextAnchorSeq += 1
    fieldIdRef.current = `field-${nextAnchorSeq}`
  }
  const fieldId = fieldIdRef.current
  const [open, setOpen] = useState(false)
  const colorDragged = useRef(false)
  const onOpenChangeRef = useRef(onOpenChange)
  onOpenChangeRef.current = onOpenChange

  useEffect(() => {
    const onActiveChange = (nextActiveId: string | null): void => {
      if (nextActiveId !== fieldId) {
        setOpen((prev) => {
          if (prev) onOpenChangeRef.current?.(false)
          return false
        })
      }
    }
    activeFieldListeners.add(onActiveChange)
    return () => {
      activeFieldListeners.delete(onActiveChange)
      if (activeFieldId === fieldId) {
        publishActiveField(null)
      }
    }
  }, [fieldId])

  const setOpenState = (next: boolean) => {
    setOpen(next)
    onOpenChange?.(next)
    if (next) {
      publishActiveField(fieldId)
    } else if (activeFieldId === fieldId) {
      publishActiveField(null)
    }
  }

  return (
    <>
      <button
        type="button"
        className="studio-color-field color-drag-source"
        aria-label={label}
        aria-pressed={open}
        draggable
        data-color-anchor={open ? fieldId : undefined}
        {...(testId !== undefined ? { 'data-testid': testId } : {})}
        onDragStart={(event) => {
          colorDragged.current = true
          setColorDragData(event, value)
        }}
        onClick={() => {
          if (colorDragged.current) {
            colorDragged.current = false
            return
          }
          setOpenState(!open)
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <span className="swatch" style={{ backgroundColor: value }} />
      </button>
      <ColorPickerModal
        open={open}
        color={value}
        previousColor={value}
        recentColors={recentColors}
        paletteColors={paletteColors}
        onChange={onChange}
        onSelectPresetPaletteMatch={onChange}
        onClose={() => setOpenState(false)}
        anchorSelector={`[data-color-anchor='${fieldId}']`}
      />
    </>
  )
}
