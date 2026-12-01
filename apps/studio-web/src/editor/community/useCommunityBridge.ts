import { useCallback, useEffect, useState } from 'react'
import { encodePng } from '../export'
import {
  adoptCommunitySearch,
  currentCommunitySession,
  leaveToCommunityLogout,
  replaceCommunitySearch,
  storeCommunitySession,
} from './browser'
import { buildPublishForm } from './publishForm'
import { communityHomeUrl, communityLoginUrl, communityOrigin, type CommunitySession } from './contract'
import { translateActive } from '../locale'

export const COMMUNITY_COVER_MAX_EDGE = 1024
export const COMMUNITY_COVER_MAX_PIXELS = 512 * 512

export function validateCommunityCoverSize(width: number, height: number): string | null {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    width > COMMUNITY_COVER_MAX_EDGE ||
    height > COMMUNITY_COVER_MAX_EDGE ||
    width * height > COMMUNITY_COVER_MAX_PIXELS
  ) {
    return translateActive('community.extra.tooLarge')
  }
  return null
}

export interface CommunityBridgeController {
  readonly session: CommunitySession | null
  readonly status: string
  readonly publishing: boolean
  readonly publishError: string | null
  readonly publishedUrl: string | null
  readonly clearPublishState: () => void
  readonly homeUrl: string
  readonly loginUrl: string
  readonly logout: () => void
  readonly publish: (input: {
    projectId: string
    title: string
    caption: string
    width: number
    height: number
    pixels: Uint8ClampedArray
  }) => Promise<boolean>
}

export function useCommunityBridge(): CommunityBridgeController {
  const [session, setSession] = useState<CommunitySession | null>(null)
  const [status, setStatus] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void adoptCommunitySearch(window.location.search, window.location.hash).then((next) => {
      if (cancelled) return
      setSession(next)
      replaceCommunitySearch()
    })
    return () => {
      cancelled = true
    }
  }, [])

  const clearPublishState = useCallback(() => {
    setPublishError(null)
    setPublishedUrl(null)
  }, [])

  const publish = useCallback(
    async (input: {
      projectId: string
      title: string
      caption: string
      width: number
      height: number
      pixels: Uint8ClampedArray
    }): Promise<boolean> => {
      setPublishError(null)
      setPublishedUrl(null)

      const sizeError = validateCommunityCoverSize(input.width, input.height)
      if (sizeError !== null) {
        setPublishError(sizeError)
        setStatus(sizeError)
        return false
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const msg = translateActive('community.extra.publishFailed')
        setPublishError(msg)
        setStatus(msg)
        return false
      }

      const active = await currentCommunitySession()
      setSession(active)
      if (!active) {
        const msg = translateActive('community.extra.signInFirst')
        setPublishError(msg)
        setStatus(msg)
        return false
      }

      setPublishing(true)
      try {
        const png = await encodePng(input.pixels, input.width, input.height)
        const body = buildPublishForm({
          title: input.title,
          caption: input.caption,
          projectId: input.projectId,
          epoch: active.epoch,
          png,
        })
        const response = await fetch(`${communityOrigin()}/api/studio/publish`, {
          method: 'POST',
          referrerPolicy: 'no-referrer',
          headers: { authorization: `Bearer ${active.accessToken}` },
          body,
        })
        const payload = (await response.json().catch(() => null)) as
          | { url?: string; error?: string }
          | null
        if (response.status === 401) {
          storeCommunitySession(null)
          setSession(null)
        }
        if (!response.ok || !payload?.url) {
          const msg =
            payload?.error === 'invalid_cover'
              ? translateActive('community.extra.tooLarge')
              : translateActive('community.extra.publishFailed')
          setPublishError(msg)
          setStatus(msg)
          return false
        }
        setStatus(translateActive('community.extra.published'))
        setPublishedUrl(payload.url)
        return true
      } catch {
        const msg = translateActive('community.extra.publishFailed')
        setPublishError(msg)
        setStatus(msg)
        return false
      } finally {
        setPublishing(false)
      }
    },
    [],
  )

  return {
    session,
    status,
    publishing,
    publishError,
    publishedUrl,
    clearPublishState,
    homeUrl: communityHomeUrl(),
    loginUrl: communityLoginUrl(),
    logout: leaveToCommunityLogout,
    publish,
  }
}
