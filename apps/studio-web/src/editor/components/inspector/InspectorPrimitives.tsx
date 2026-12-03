import { useId, type ReactNode } from 'react'

export interface InspectorSectionProps {
  readonly title: string
  readonly badge?: string | undefined
  readonly headerAction?: ReactNode | undefined
  readonly testId?: string | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

export function InspectorSection({
  title,
  badge,
  headerAction,
  testId,
  className = '',
  children,
}: InspectorSectionProps) {
  return (
    <section
      className={`inspector-section ${className}`.trim()}
      {...(testId !== undefined ? { 'data-testid': testId } : {})}
    >
      <header className="inspector-section-head">
        <span className="inspector-section-title">{title}</span>
        {badge !== undefined ? <span className="inspector-scope-badge">{badge}</span> : null}
        {headerAction}
      </header>
      <div className="inspector-section-body">{children}</div>
    </section>
  )
}

export interface DisclosureGroupProps {
  readonly label: string
  readonly expanded: boolean
  readonly onToggle: () => void
  readonly toggleTestId?: string | undefined
  readonly panelTestId?: string | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

export function DisclosureGroup({
  label,
  expanded,
  onToggle,
  toggleTestId,
  panelTestId,
  className = '',
  children,
}: DisclosureGroupProps) {
  const panelId = useId()
  return (
    <div className={`disclosure-group ${expanded ? 'is-expanded' : ''} ${className}`.trim()}>
      <button
        type="button"
        className="disclosure-toggle"
        aria-expanded={expanded}
        aria-controls={panelId}
        {...(toggleTestId !== undefined ? { 'data-testid': toggleTestId } : {})}
        onClick={onToggle}
      >
        <span className="disclosure-chevron" aria-hidden="true">
          {expanded ? '▾' : '▸'}
        </span>
        <span className="disclosure-label">{label}</span>
      </button>
      {expanded ? (
        <div
          id={panelId}
          className="disclosure-panel"
          {...(panelTestId !== undefined ? { 'data-testid': panelTestId } : {})}
        >
          {children}
        </div>
      ) : null}
    </div>
  )
}

export interface PropertySliderRowProps {
  readonly label: string
  readonly valueText?: string | undefined
  readonly min: number
  readonly max: number
  readonly step?: number | undefined
  readonly value: number
  readonly ariaLabel?: string | undefined
  readonly testId?: string | undefined
  readonly disabled?: boolean | undefined
  readonly onChange: (value: number) => void
  readonly onPointerUp?: (() => void) | undefined
  readonly onKeyUp?: (() => void) | undefined
  readonly onBlur?: (() => void) | undefined
}

export function PropertySliderRow({
  label,
  valueText,
  min,
  max,
  step = 1,
  value,
  ariaLabel,
  testId,
  disabled = false,
  onChange,
  onPointerUp,
  onKeyUp,
  onBlur,
}: PropertySliderRowProps) {
  return (
    <label className="property-slider-row">
      <div className="property-slider-head">
        <span className="property-slider-label">{label}</span>
        {valueText !== undefined ? (
          <span className="property-slider-value tabular">{valueText}</span>
        ) : null}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        {...(testId !== undefined ? { 'data-testid': testId } : {})}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onPointerUp}
        onKeyUp={onKeyUp}
        onBlur={onBlur}
      />
    </label>
  )
}

export interface SegmentedOption<T extends string> {
  readonly id: T
  readonly label: string
  readonly testId?: string | undefined
  readonly title?: string | undefined
}

export interface SegmentedControlProps<T extends string> {
  readonly ariaLabel: string
  readonly options: readonly SegmentedOption<T>[]
  readonly value: T
  readonly testId?: string | undefined
  readonly onChange: (value: T) => void
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  testId,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div
      className="segmented-control"
      role="group"
      aria-label={ariaLabel}
      {...(testId !== undefined ? { 'data-testid': testId } : {})}
    >
      {options.map((opt) => {
        const active = opt.id === value
        return (
          <button
            key={opt.id}
            type="button"
            className={`segmented-option ${active ? 'active' : ''}`}
            aria-pressed={active}
            {...(opt.title !== undefined ? { title: opt.title } : {})}
            {...(opt.testId !== undefined ? { 'data-testid': opt.testId } : {})}
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
