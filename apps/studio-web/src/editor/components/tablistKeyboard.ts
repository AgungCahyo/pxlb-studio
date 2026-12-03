import type { KeyboardEvent } from 'react'

export function handleTablistKeyDown<T extends string>(
  event: KeyboardEvent<HTMLElement>,
  tabs: readonly T[],
  activeTab: T,
  onSelectTab: (tab: T) => void,
): void {
  if (tabs.length === 0) return
  const currentIndex = Math.max(0, tabs.indexOf(activeTab))
  let nextIndex: number | null = null

  if (event.key === 'ArrowRight') {
    nextIndex = (currentIndex + 1) % tabs.length
  } else if (event.key === 'ArrowLeft') {
    nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
  } else if (event.key === 'Home') {
    nextIndex = 0
  } else if (event.key === 'End') {
    nextIndex = tabs.length - 1
  }

  if (nextIndex === null) return
  event.preventDefault()
  const nextTab = tabs[nextIndex]
  if (nextTab === undefined) return
  onSelectTab(nextTab)

  const tabElements = event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')
  const nextElement = tabElements.item(nextIndex)
  nextElement?.focus()
}
