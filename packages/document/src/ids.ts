export type Id = string
export type IdFactory = (prefix?: string) => Id

let globalCounter = 0

export function createIdFactory(scope = 'pxlb', seed?: string): IdFactory {
  const stamp = Date.now().toString(36)
  const salt = seed ?? Math.random().toString(36).slice(2, 10)
  return (prefix = 'id') => `${scope}_${prefix}_${stamp}_${salt}_${(globalCounter++).toString(36)}`
}

export function createDeterministicIdFactory(start = 0): IdFactory {
  let counter = start
  return (prefix = 'id') => `${prefix}_${(counter++).toString(36)}`
}

