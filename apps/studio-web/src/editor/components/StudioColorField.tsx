import { useState } from 'react'
import { ColorPickerModal } from './ColorPickerModal'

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
  const [open, setOpen] = useState(false)
  const setOpenState = (next: boolean) => {
    setOpen(next)
    onOpenChange?.(next)
  }
  return (
    <>
      <button
        type="button"
        className="studio-color-field"
        aria-label={label}
        aria-pressed={open}
        data-color-anchor={open ? 'true' : undefined}
        {...(testId !== undefined ? { 'data-testid': testId } : {})}
        onClick={() => setOpenState(!open)}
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
        anchorSelector="[data-color-anchor='true']"
      />
    </>
  )
}
