import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'
import {
  getAllFrameTags,
  setActiveFrame,
  type Id,
  type ProjectDocument,
  type TagDirection,
} from '@pxlb/document'
import type { EditorHistory } from '../history'

export interface PlaybackStepInput {
  readonly frameCount: number
  readonly currentIndex: number
  readonly loopStart: number
  readonly loopEnd: number
  readonly direction: TagDirection
  readonly maxLoops: number
  readonly currentDirection: 1 | -1
  readonly currentLoopCount: number
}

export interface PlaybackStepResult {
  readonly nextIndex: number
  readonly nextDirection: 1 | -1
  readonly nextLoopCount: number
  readonly shouldStop: boolean
}

export function computeNextPlaybackStep({
  frameCount,
  currentIndex,
  loopStart,
  loopEnd,
  direction,
  maxLoops,
  currentDirection,
  currentLoopCount,
}: PlaybackStepInput): PlaybackStepResult {
  if (frameCount <= 1) {
    return {
      nextIndex: 0,
      nextDirection: currentDirection,
      nextLoopCount: currentLoopCount,
      shouldStop: false,
    }
  }

  let nextIdx = loopStart
  let nextDir = currentDirection
  let nextLoops = currentLoopCount

  if (loopStart === loopEnd) {
    nextLoops += 1
    if (maxLoops > 0 && nextLoops >= maxLoops) {
      return {
        nextIndex: loopStart,
        nextDirection: nextDir,
        nextLoopCount: nextLoops,
        shouldStop: true,
      }
    }
    nextIdx = loopStart
  } else if (direction === 'forward') {
    if (currentIndex < loopStart || currentIndex > loopEnd) {
      nextIdx = loopStart
    } else if (currentIndex >= loopEnd) {
      nextLoops += 1
      if (maxLoops > 0 && nextLoops >= maxLoops) {
        return {
          nextIndex: loopStart,
          nextDirection: nextDir,
          nextLoopCount: nextLoops,
          shouldStop: true,
        }
      }
      nextIdx = loopStart
    } else {
      nextIdx = currentIndex + 1
    }
  } else if (direction === 'reverse') {
    if (currentIndex < loopStart || currentIndex > loopEnd) {
      nextIdx = loopEnd
    } else if (currentIndex <= loopStart) {
      nextLoops += 1
      if (maxLoops > 0 && nextLoops >= maxLoops) {
        return {
          nextIndex: loopEnd,
          nextDirection: nextDir,
          nextLoopCount: nextLoops,
          shouldStop: true,
        }
      }
      nextIdx = loopEnd
    } else {
      nextIdx = currentIndex - 1
    }
  } else {
    // ping-pong
    if (currentIndex < loopStart || currentIndex > loopEnd) {
      nextDir = 1
      nextIdx = loopStart
    } else if (nextDir === 1) {
      if (currentIndex >= loopEnd) {
        nextDir = -1
        nextIdx = Math.max(loopStart, loopEnd - 1)
      } else {
        nextIdx = currentIndex + 1
      }
    } else {
      if (currentIndex <= loopStart) {
        nextLoops += 1
        if (maxLoops > 0 && nextLoops >= maxLoops) {
          return {
            nextIndex: loopStart,
            nextDirection: nextDir,
            nextLoopCount: nextLoops,
            shouldStop: true,
          }
        }
        nextDir = 1
        nextIdx = Math.min(loopEnd, loopStart + 1)
      } else {
        nextIdx = currentIndex - 1
      }
    }
  }

  return {
    nextIndex: nextIdx,
    nextDirection: nextDir,
    nextLoopCount: nextLoops,
    shouldStop: false,
  }
}

export interface UsePlaybackEngineParams {
  readonly documentModel: ProjectDocument
  readonly activeTagId: Id | null
  readonly activeTagIdRef: MutableRefObject<Id | null>
  readonly animationSpeedMultiplier: number
  readonly historyRef: MutableRefObject<EditorHistory>
  readonly setHistory: Dispatch<SetStateAction<EditorHistory>>
}

export function usePlaybackEngine({
  documentModel,
  activeTagId,
  activeTagIdRef,
  animationSpeedMultiplier,
  historyRef,
  setHistory,
}: UsePlaybackEngineParams) {
  const [isPlaying, setIsPlaying] = useState(false)
  const [previewPlaying, setPreviewPlaying] = useState(false)
  const [previewFrameIdx, setPreviewFrameIdx] = useState(0)
  const playDirectionRef = useRef<1 | -1>(1)
  const playLoopCountRef = useRef(0)

  useEffect(() => {
    if (isPlaying) {
      playDirectionRef.current = 1
      playLoopCountRef.current = 0
    }
  }, [isPlaying, activeTagId])

  // Main animation playback timer (respects active frame tag loop range, direction, loopCount, and speed multiplier)
  useEffect(() => {
    if (!isPlaying || documentModel.frames.length <= 1) return
    const currentFrame = documentModel.frames.find((f) => f.id === documentModel.activeFrameId)
    const rawDelay = currentFrame?.durationMs ?? 120
    const delay = Math.max(16, Math.round(rawDelay / Math.max(0.2, animationSpeedMultiplier)))
    const timer = window.setTimeout(() => {
      const doc = historyRef.current.present.document
      const frames = doc.frames
      if (frames.length <= 1) return
      const tag =
        activeTagIdRef.current !== null
          ? getAllFrameTags(doc).find((t) => t.id === activeTagIdRef.current)
          : undefined
      const loopStart = tag !== undefined ? Math.max(0, Math.min(frames.length - 1, tag.start)) : 0
      const loopEnd =
        tag !== undefined
          ? Math.max(loopStart, Math.min(frames.length - 1, tag.end))
          : frames.length - 1
      const direction: TagDirection = tag?.direction ?? 'forward'
      const maxLoops = tag?.loopCount ?? 0
      const idx = frames.findIndex((f) => f.id === doc.activeFrameId)

      const step = computeNextPlaybackStep({
        frameCount: frames.length,
        currentIndex: idx,
        loopStart,
        loopEnd,
        direction,
        maxLoops,
        currentDirection: playDirectionRef.current,
        currentLoopCount: playLoopCountRef.current,
      })

      playDirectionRef.current = step.nextDirection
      playLoopCountRef.current = step.nextLoopCount
      if (step.shouldStop) {
        setIsPlaying(false)
        return
      }

      const nextFrame = frames[step.nextIndex]
      if (nextFrame === undefined) return
      setHistory((current) => ({
        ...current,
        present: {
          ...current.present,
          document: setActiveFrame(current.present.document, nextFrame.id),
        },
      }))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [
    isPlaying,
    documentModel.activeFrameId,
    documentModel.frames,
    animationSpeedMultiplier,
    activeTagIdRef,
    historyRef,
    setHistory,
  ])

  // Independent Preview animation timer
  useEffect(() => {
    if (!previewPlaying || documentModel.frames.length <= 1) return
    const frame = documentModel.frames[previewFrameIdx % documentModel.frames.length]
    const rawDelay = frame?.durationMs ?? 120
    const delay = Math.max(16, Math.round(rawDelay / Math.max(0.2, animationSpeedMultiplier)))
    const timer = window.setTimeout(() => {
      setPreviewFrameIdx((idx) => (idx + 1) % documentModel.frames.length)
    }, delay)
    return () => window.clearTimeout(timer)
  }, [previewPlaying, previewFrameIdx, documentModel.frames, animationSpeedMultiplier])

  return {
    isPlaying,
    setIsPlaying,
    previewPlaying,
    setPreviewPlaying,
    previewFrameIdx,
    setPreviewFrameIdx,
  }
}
