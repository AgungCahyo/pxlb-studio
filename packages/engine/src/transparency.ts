export type IndexedTransparencyPolicy =
  | { readonly mode: 'empty-index-0' }
  | { readonly mode: 'paper-index-0' }

export const DEFAULT_INDEXED_TRANSPARENCY_POLICY: IndexedTransparencyPolicy =
  Object.freeze({ mode: 'empty-index-0' })

export interface ResolvedIndexedColor {
  readonly index: number
  readonly color: string
  readonly transparent: boolean
}

export function isTransparentIndexedIndex(
  index: number,
  policy: IndexedTransparencyPolicy = DEFAULT_INDEXED_TRANSPARENCY_POLICY,
): boolean {
  return policy.mode === 'empty-index-0' && index === 0
}
