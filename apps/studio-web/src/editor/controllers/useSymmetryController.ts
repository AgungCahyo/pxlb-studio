import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SymmetryGroup } from '../model'
import { computeSymmetrySegments, type SymmetrySegment } from '../utils/geometry'

export interface UseSymmetryControllerParams {
  readonly width: number
  readonly height: number
}

export function useSymmetryController({ width, height }: UseSymmetryControllerParams) {
  const [symmetryGroups, setSymmetryGroups] = useState<SymmetryGroup[]>([
    { id: 1, enabled: true, count: 2, mode: 'mirror', angle: 0, centerX: 16, centerY: 16, color: '#3b82f6' },
  ])
  const [selectedGroupId, setSelectedGroupId] = useState(1)
  const symmetryGroupsRef = useRef(symmetryGroups)

  useEffect(() => {
    symmetryGroupsRef.current = symmetryGroups
  }, [symmetryGroups])

  const selectedSymGroup = useMemo(
    () => symmetryGroups.find((group) => group.id === selectedGroupId) ?? symmetryGroups[0],
    [symmetryGroups, selectedGroupId],
  )

  const updateSymmetryGroup = useCallback((id: number, patch: Partial<SymmetryGroup>): void => {
    setSymmetryGroups((groups) =>
      groups.map((group) => (group.id === id ? { ...group, ...patch } : group)),
    )
  }, [])

  const addSymmetryGroup = useCallback((): void => {
    const nextId = symmetryGroups.reduce((max, group) => Math.max(max, group.id), 0) + 1
    setSymmetryGroups([
      ...symmetryGroups,
      {
        id: nextId,
        enabled: true,
        count: 2,
        mode: 'mirror',
        angle: 0,
        centerX: width / 2,
        centerY: height / 2,
        color: '#ef4444',
      },
    ])
    setSelectedGroupId(nextId)
  }, [symmetryGroups, width, height])

  const removeSymmetryGroup = useCallback(
    (id: number): void => {
      const next = symmetryGroups.filter((group) => group.id !== id)
      if (next.length === 0) return
      if (selectedGroupId === id) {
        const fallback = next[0]
        if (fallback !== undefined) setSelectedGroupId(fallback.id)
      }
      setSymmetryGroups(next)
    },
    [symmetryGroups, selectedGroupId],
  )

  const resetSymmetryCenter = useCallback((nextWidth: number, nextHeight: number): void => {
    setSymmetryGroups((groups) =>
      groups.map((g) => ({ ...g, centerX: nextWidth / 2, centerY: nextHeight / 2 })),
    )
  }, [])

  const symmetrySegments = useCallback(
    (group: SymmetryGroup): SymmetrySegment[] => computeSymmetrySegments(group, width, height),
    [width, height],
  )

  return {
    symmetryGroups,
    setSymmetryGroups,
    symmetryGroupsRef,
    selectedGroupId,
    setSelectedGroupId,
    selectedSymGroup,
    updateSymmetryGroup,
    addSymmetryGroup,
    removeSymmetryGroup,
    resetSymmetryCenter,
    symmetrySegments,
  }
}
