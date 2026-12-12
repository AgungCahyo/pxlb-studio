import type { ReactNode } from 'react'
import type { AutotileRuleMode, Id } from '@pxlb/document'

const PEERING_SLOTS: ReadonlyArray<{
  readonly label: string
  readonly peeringIndex: number | null
  readonly testSuffix: string
}> = [
  { label: 'NW', peeringIndex: 7, testSuffix: 'nw' },
  { label: 'N', peeringIndex: 0, testSuffix: 'n' },
  { label: 'NE', peeringIndex: 1, testSuffix: 'ne' },
  { label: 'W', peeringIndex: 6, testSuffix: 'w' },
  { label: '·', peeringIndex: null, testSuffix: 'center' },
  { label: 'E', peeringIndex: 2, testSuffix: 'e' },
  { label: 'SW', peeringIndex: 5, testSuffix: 'sw' },
  { label: 'S', peeringIndex: 4, testSuffix: 's' },
  { label: 'SE', peeringIndex: 3, testSuffix: 'se' },
]

export function isPeeringSlotAllowed(peeringIndex: number, mode: AutotileRuleMode): boolean {
  if (mode === 'edge4') return peeringIndex % 2 === 0
  if (mode === 'corner') return peeringIndex % 2 === 1
  return true
}

export interface PeeringMatrixEditorProps {
  readonly peering: readonly (Id | null)[]
  readonly mode: AutotileRuleMode
  readonly terrainColorById: ReadonlyMap<Id, string>
  readonly selfColor?: string
  readonly fallbackColor?: string
  readonly centerActive?: boolean
  readonly centerTitle?: string
  readonly centerContent?: ReactNode
  readonly onCenterClick?: () => void
  readonly onSlotClick: (peeringIndex: number) => void
  readonly testIdPrefix: string
  readonly containerTestId: string
  readonly compact?: boolean
}

export function PeeringMatrixEditor({
  peering,
  mode,
  terrainColorById,
  selfColor,
  fallbackColor,
  centerActive = false,
  centerTitle,
  centerContent,
  onCenterClick,
  onSlotClick,
  testIdPrefix,
  containerTestId,
  compact = false,
}: PeeringMatrixEditorProps) {
  return (
    <div
      className={`tile-ws-peering-pad ${compact ? 'compact' : ''}`}
      data-testid={containerTestId}
    >
      {PEERING_SLOTS.map((slot) => {
        if (slot.peeringIndex === null) {
          if (onCenterClick) {
            return (
              <button
                key="center"
                type="button"
                className={`tile-ws-peering-cell is-center ${centerActive ? 'active' : ''}`}
                data-testid={`${testIdPrefix}center`}
                title={centerTitle}
                style={selfColor ? { borderColor: selfColor } : undefined}
                onClick={onCenterClick}
              >
                {centerContent ?? slot.label}
              </button>
            )
          }
          return (
            <span
              key="center"
              className="tile-ws-peering-cell is-center"
              data-testid={`${testIdPrefix}center`}
              style={selfColor ? { borderColor: selfColor } : undefined}
            >
              {centerContent ?? slot.label}
            </span>
          )
        }

        const idx = slot.peeringIndex
        const allowed = isPeeringSlotAllowed(idx, mode)
        const slotTerrainId = peering[idx] ?? null
        const slotColor =
          slotTerrainId === '__self__'
            ? (selfColor ?? fallbackColor ?? null)
            : slotTerrainId
              ? (terrainColorById.get(slotTerrainId) ?? fallbackColor ?? selfColor ?? null)
              : null

        return (
          <button
            key={slot.testSuffix}
            type="button"
            disabled={!allowed}
            className={`tile-ws-peering-cell tabular ${slotColor ? 'is-set' : ''} ${
              !allowed ? 'is-disabled' : ''
            }`}
            data-testid={`${testIdPrefix}${slot.testSuffix}`}
            aria-pressed={Boolean(slotTerrainId)}
            style={
              slotColor
                ? {
                    backgroundColor: slotColor,
                    borderColor: slotColor,
                  }
                : undefined
            }
            onClick={() => onSlotClick(idx)}
          >
            {slot.label}
          </button>
        )
      })}
    </div>
  )
}
