import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Project3DSettings, ProjectDocument } from '@pxlb/document'
import { encodePng } from '../export'
import { normalizeProject3DSettings } from '../three/settings'
import {
  isThreeDEnabled,
  resolveAllowedCommunityOutputMode,
} from '../config/featureFlags'
import {
  adoptCommunityState,
  loadCommunityLaunchContext,
  loadCommunitySession,
  leaveToCommunityLogout,
  replaceCommunitySearch,
  storeCommunityLaunchContext,
  storeCommunitySession,
  verifyCommunitySession,
  type CommunityReauthReason,
} from './browser'
import {
  buildPublishForm,
  computeColorUsageFromPixels,
  type CommunityPublishOutputMode,
} from './publishForm'
import {
  communityHomeUrl,
  communityLoginUrl,
  communityOrigin,
  communityReauthUrl,
  communityReturnUrl,
  readCommunityLaunchContext,
  resolveCommunityResultUrl,
  type CommunityLaunchContext,
  type CommunitySession,
} from './contract'
import { translateActive } from '../locale'

export const COMMUNITY_COVER_MAX_EDGE = 1024
export const COMMUNITY_COVER_MAX_PIXELS = 512 * 512
export const COMMUNITY_EPOCH_POLL_MS = 45_000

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

export interface CommunityPublishInput {
  readonly projectId: string
  readonly title: string
  readonly caption: string
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
  readonly outputMode?: CommunityPublishOutputMode
  readonly documentModel?: ProjectDocument
  readonly threeDSettings?: Project3DSettings
  readonly tags?: string | readonly string[]
  readonly allowPngDownload?: boolean
  readonly forkedFrom?: string | null
  readonly challengeId?: string | null
  readonly groupId?: string | null
}

export interface CommunityBridgeController {
  readonly session: CommunitySession | null
  readonly launchContext: CommunityLaunchContext | null
  readonly status: string
  readonly publishing: boolean
  readonly publishError: string | null
  readonly publishedUrl: string | null
  readonly publishedChallengeUrl: string | null
  readonly publishedGroupUrl: string | null
  readonly reauthRequired: CommunityReauthReason | null
  readonly reauthUrl: string
  readonly returnUrl: string | null
  readonly clearPublishState: () => void
  readonly clearLaunchContext: () => void
  readonly dismissReauthPrompt: () => void
  readonly homeUrl: string
  readonly loginUrl: string
  readonly logout: () => void
  readonly publish: (input: CommunityPublishInput) => Promise<boolean>
}

function communityLaunchSearch(): string {
  if (typeof window === 'undefined') return ''
  if (window.location.pathname.replace(/\/+$/, '').toLowerCase() !== '/editor') {
    return window.location.search
  }
  const params = new URLSearchParams(
    window.location.search.startsWith('?') ? window.location.search.slice(1) : window.location.search,
  )
  params.delete('project')
  const rest = params.toString()
  return rest.length > 0 ? `?${rest}` : ''
}

export function useCommunityBridge(
  epochPollMs = COMMUNITY_EPOCH_POLL_MS,
): CommunityBridgeController {
  const [session, setSession] = useState<CommunitySession | null>(() =>
    typeof window === 'undefined' ? null : loadCommunitySession(),
  )
  const [launchContext, setLaunchContext] = useState<CommunityLaunchContext | null>(() => {
    if (typeof window === 'undefined') return null
    return (
      readCommunityLaunchContext(window.location.hash, communityLaunchSearch()) ??
      loadCommunityLaunchContext()
    )
  })
  const [status, setStatus] = useState('')
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null)
  const [publishedChallengeUrl, setPublishedChallengeUrl] = useState<string | null>(null)
  const [publishedGroupUrl, setPublishedGroupUrl] = useState<string | null>(null)
  const [reauthRequired, setReauthRequired] = useState<CommunityReauthReason | null>(null)
  const [reauthPath, setReauthPath] = useState<string>('/api/studio/handoff')

  useEffect(() => {
    let cancelled = false
    void adoptCommunityState(communityLaunchSearch(), window.location.hash).then((next) => {
      if (cancelled) return
      setSession(next.session)
      if (next.context !== null) {
        setLaunchContext(next.context)
      }
      if (next.reauthRequired !== null) {
        setReauthRequired(next.reauthRequired)
        if (next.reauthPath) setReauthPath(next.reauthPath)
        setStatus(
          next.reauthRequired === 'revoked'
            ? 'PXLB session revoked — sign in again to publish (local work stays saved)'
            : 'PXLB session expired — sign in again to publish (local work stays saved)',
        )
      } else if (next.session !== null) {
        setReauthRequired(null)
        setReauthPath(next.session.reauthPath)
      }
      replaceCommunitySearch()
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (session === null) return
    let active = true
    const poll = () => {
      void verifyCommunitySession().then((res) => {
        if (!active) return
        if (res.reauthRequired !== null) {
          setSession(null)
          setReauthRequired(res.reauthRequired)
          if (res.reauthPath) setReauthPath(res.reauthPath)
          setStatus(
            res.reauthRequired === 'revoked'
              ? 'PXLB session revoked — sign in again to publish (local work stays saved)'
              : 'PXLB session expired — sign in again to publish (local work stays saved)',
          )
          return
        }
        if (res.session !== null) {
          setSession(res.session)
          setReauthPath(res.session.reauthPath)
        }
      })
    }
    const onFocus = () => poll()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') poll()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    const timer =
      epochPollMs > 0 ? window.setInterval(poll, Math.max(1_000, epochPollMs)) : null
    return () => {
      active = false
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
      if (timer !== null) window.clearInterval(timer)
    }
  }, [session, epochPollMs])

  const clearPublishState = useCallback(() => {
    setPublishError(null)
    setPublishedUrl(null)
    setPublishedChallengeUrl(null)
    setPublishedGroupUrl(null)
  }, [])

  const clearLaunchContext = useCallback(() => {
    storeCommunityLaunchContext(null)
    setLaunchContext(null)
  }, [])

  const dismissReauthPrompt = useCallback(() => {
    setReauthRequired(null)
    setStatus('')
  }, [])

  const publish = useCallback(async (input: CommunityPublishInput): Promise<boolean> => {
    setPublishError(null)
    setPublishedUrl(null)
    setPublishedChallengeUrl(null)
    setPublishedGroupUrl(null)

    const sizeError = validateCommunityCoverSize(input.width, input.height)
    if (sizeError !== null) {
      setPublishError(sizeError)
      setStatus(sizeError)
      return false
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const msg = translateActive('community.extra.publishFailedOffline')
      setPublishError(msg)
      setStatus(msg)
      return false
    }

    const verified = await verifyCommunitySession()
    setSession(verified.session)
    if (!verified.session) {
      if (verified.reauthRequired !== null) {
        setReauthRequired(verified.reauthRequired)
        if (verified.reauthPath) setReauthPath(verified.reauthPath)
        const reauthMsg =
          verified.reauthRequired === 'revoked'
            ? 'Session revoked on PXLB. Sign in again to publish — your local project is untouched.'
            : 'Session expired. Sign in again to publish — your local project is untouched.'
        setPublishError(reauthMsg)
        setStatus(reauthMsg)
        return false
      }
      const msg = translateActive('community.extra.signInFirst')
      setPublishError(msg)
      setStatus(msg)
      return false
    }

    const active = verified.session
    setPublishing(true)
    try {
      const png = await encodePng(input.pixels, input.width, input.height)
      const colorUsage = computeColorUsageFromPixels(input.pixels)
      const outputMode: CommunityPublishOutputMode = resolveAllowedCommunityOutputMode(
        input.outputMode,
        isThreeDEnabled(),
      )
      let glb: Blob | undefined
      let resolved3D: Project3DSettings | undefined
      if (isThreeDEnabled() && (outputMode === '3d' || outputMode === 'both')) {
        const [
          { exportVolumetricDocumentToGlb },
          { enableVolumetricModeOnDocument },
          docPkg,
        ] = await Promise.all([
          import('../three/export3d'),
          import('../volumetric/faceCanvasBridge'),
          import('@pxlb/document'),
        ])
        resolved3D = normalizeProject3DSettings(input.threeDSettings ?? input.documentModel?.threeD)
        let targetDoc = input.documentModel
        if (!targetDoc) {
          const base = docPkg.createDocument({
            title: input.title || 'Community 3D',
            width: input.width,
            height: input.height,
            colorMode: 'rgba8',
          })
          const baseLayerId = base.rootLayerIds[0]
          const baseCel = baseLayerId ? docPkg.findCel(base, baseLayerId, base.activeFrameId) : null
          targetDoc = baseCel
            ? docPkg.setCelBuffer(
                base,
                baseCel.id,
                docPkg.createPixelBufferFromBytes('rgba8', input.width, input.height, input.pixels),
              )
            : base
        }
        const volumetricDoc = targetDoc.volumetric
          ? targetDoc
          : enableVolumetricModeOnDocument(targetDoc)
        glb = await exportVolumetricDocumentToGlb(volumetricDoc, {
          roughness: resolved3D.roughness,
          metalness: resolved3D.metalness,
        })
      }
      const body = buildPublishForm({
        title: input.title,
        caption: input.caption,
        projectId: input.projectId,
        epoch: active.epoch,
        png,
        ...(glb !== undefined ? { outputMode, glb } : {}),
        ...(resolved3D !== undefined ? { threeDSettings: resolved3D } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
        colorUsage,
        allowPngDownload: input.allowPngDownload ?? false,
        ...(input.forkedFrom ? { forkedFrom: input.forkedFrom } : {}),
        ...(input.challengeId ? { challengeId: input.challengeId } : {}),
        ...(input.groupId ? { groupId: input.groupId } : {}),
      })
      const response = await fetch(`${communityOrigin()}/api/studio/publish`, {
        method: 'POST',
        referrerPolicy: 'no-referrer',
        headers: { authorization: `Bearer ${active.accessToken}` },
        body,
      })
      const payload = (await response.json().catch(() => null)) as
        | {
            url?: string
            challengeUrl?: string
            groupUrl?: string
            error?: string
          }
        | null
      if (response.status === 401 || payload?.error === 'session_revoked') {
        storeCommunitySession(null)
        setSession(null)
        setReauthRequired('revoked')
        setReauthPath(active.reauthPath)
        const reauthMsg =
          'Your PXLB session was revoked or expired. Re-authenticate to publish — your local canvas stays safe.'
        setPublishError(reauthMsg)
        setStatus(reauthMsg)
        return false
      }
      const resolvedUrl = resolveCommunityResultUrl(payload?.url)
      if (!response.ok || !resolvedUrl) {
        const msg =
          payload?.error === 'invalid_cover'
            ? translateActive('community.extra.tooLarge')
            : translateActive('community.extra.publishFailed')
        setPublishError(msg)
        setStatus(msg)
        return false
      }
      setReauthRequired(null)
      setStatus(translateActive('community.extra.published'))
      setPublishedUrl(resolvedUrl)
      setPublishedChallengeUrl(resolveCommunityResultUrl(payload?.challengeUrl))
      setPublishedGroupUrl(resolveCommunityResultUrl(payload?.groupUrl))
      return true
    } catch {
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false
      const msg = translateActive(
        isOffline ? 'community.extra.publishFailedOffline' : 'community.extra.publishFailed',
      )
      setPublishError(msg)
      setStatus(msg)
      return false
    } finally {
      setPublishing(false)
    }
  }, [])

  const reauthUrl = useMemo(
    () => communityReauthUrl(session ?? { reauthPath }, launchContext),
    [session, reauthPath, launchContext],
  )
  const returnUrl = useMemo(
    () => communityReturnUrl(launchContext?.returnTo),
    [launchContext?.returnTo],
  )

  return {
    session,
    launchContext,
    status,
    publishing,
    publishError,
    publishedUrl,
    publishedChallengeUrl,
    publishedGroupUrl,
    reauthRequired,
    reauthUrl,
    returnUrl,
    clearPublishState,
    clearLaunchContext,
    dismissReauthPrompt,
    homeUrl: communityHomeUrl(),
    loginUrl: communityLoginUrl(),
    logout: leaveToCommunityLogout,
    publish,
  }
}
