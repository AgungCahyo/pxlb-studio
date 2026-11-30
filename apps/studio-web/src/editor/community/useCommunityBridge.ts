import { useEffect, useState } from 'react'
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

export function useCommunityBridge() {
  const [session, setSession] = useState<CommunitySession | null>(null)
  const [status, setStatus] = useState('')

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

  async function publish(input: {
    projectId: string
    title: string
    caption: string
    width: number
    height: number
    pixels: Uint8ClampedArray
  }): Promise<void> {
    const active = await currentCommunitySession()
    setSession(active)
    if (!active) {
      setStatus('Sign in on PXLB before publishing')
      return
    }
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
    const payload = (await response.json().catch(() => null)) as { url?: string; error?: string } | null
    if (response.status === 401) {
      storeCommunitySession(null)
      setSession(null)
    }
    if (!response.ok || !payload?.url) {
      setStatus(payload?.error === 'invalid_cover' ? 'This canvas is too large to publish' : 'Publish failed')
      return
    }
    setStatus('Published to PXLB')
    window.open(payload.url, '_blank', 'noopener')
  }

  return {
    session,
    status,
    homeUrl: communityHomeUrl(),
    loginUrl: communityLoginUrl(),
    logout: leaveToCommunityLogout,
    publish,
  }
}
