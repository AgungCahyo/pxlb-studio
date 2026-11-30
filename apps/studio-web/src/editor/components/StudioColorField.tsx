import { useState } from 'react'
import { ColorPickerModal } from './ColorPickerModal'

export function StudioColorField({
  label,
  value,
  onChange,
  paletteColors = [],
  recentColors = [],
  testId,
}: {
  readonly label: string
  readonly value: string
  readonly onChange: (hex: string) => void
  readonly paletteColors?: readonly string[]
  readonly recentColors?: readonly string[]
  readonly testId?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="studio-color-field"
        aria-label={label}
        aria-pressed={open}
        {...(testId !== undefined ? { 'data-testid': testId } : {})}
        onClick={() => setOpen((current) => !current)}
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
        onClose={() => setOpen(false)}
      />
    </>
  )
}
