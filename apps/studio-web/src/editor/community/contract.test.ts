import { describe, expect, it } from 'vitest'
import {
  communityReauthUrl,
  communityReturnUrl,
  epochStillValid,
  hasCommunityCreationContext,
  mergeCommunityLaunchContext,
  parseCommunitySession,
  readCommunityLaunchContext,
  resolveCommunityOrigin,
  resolveCommunityResultUrl,
  resolveStudioOrigin,
  readHandoffNonce,
  readLoggedOut,
  sanitizeCommunityReturnTo,
  stripCommunityHash,
  stripCommunityParams,
} from './contract'
import { buildPublishForm, computeColorUsageFromPixels, normalizePublishTags } from './publishForm'

const NONCE = '11111111-1111-4111-8111-111111111111'

describe('PXLB community session contract', () => {
  it('reads a fragment nonce and drops codes from the address', () => {
    expect(readHandoffNonce(`#pxlb_nonce=${NONCE}`)).toBe(NONCE)
    expect(readHandoffNonce(`?pxlb_code=${'a'.repeat(80)}`)).toBeNull()
    expect(stripCommunityHash(`#pxlb_nonce=${NONCE}&challenge=jam&group=club&return_to=/feed&panel=1`)).toBe(
      '#panel=1',
    )
    expect(stripCommunityParams(`?pxlb_code=${'a'.repeat(24)}&tool=brush`)).toBe('?tool=brush')
    expect(stripCommunityParams('?pxlb_logged_out=1')).toBe('')
    expect(readLoggedOut('?pxlb_logged_out=1')).toBe(true)
    expect(resolveCommunityOrigin(undefined, false)).toBe('http://127.0.0.1:3001')
    expect(resolveCommunityOrigin('http://localhost:3001', false)).toBe('http://localhost:3001')
    expect(resolveCommunityOrigin('http://127.0.0.1:3001', true)).toBe('https://pxlb.fun')
    expect(resolveCommunityOrigin(undefined, true)).toBe('https://pxlb.fun')
    expect(resolveCommunityOrigin('https://pxlb.fun/', true)).toBe('https://pxlb.fun')
    expect(resolveStudioOrigin(undefined, false)).toBe('http://127.0.0.1:3000')
    expect(resolveStudioOrigin('http://127.0.0.1:3000', true)).toBe('https://studio.pxlb.fun')
    expect(resolveStudioOrigin(undefined, true)).toBe('https://studio.pxlb.fun')
    expect(resolveStudioOrigin('https://studio.pxlb.fun/', true)).toBe('https://studio.pxlb.fun')
  })

  it('supports access_token_only sessions without refreshToken and validates identity', () => {
    const session = parseCommunitySession({
      user: { id: 'user-1', username: 'ada', displayName: 'Ada', avatarUrl: null, role: 'member' },
      accessToken: 'access',
      refreshToken: null,
      sessionMode: 'access_token_only',
      reauthPath: '/api/studio/handoff',
      expiresAt: 10,
      epoch: 2,
      context: { challenge: 'spring-jam', canvas: '32x32' },
    })
    expect(session?.user.username).toBe('ada')
    expect(session?.refreshToken).toBeNull()
    expect(session?.sessionMode).toBe('access_token_only')
    expect(session?.reauthPath).toBe('/api/studio/handoff')
    expect(session?.context?.challenge).toBe('spring-jam')
    expect(session?.context?.canvasWidth).toBe(32)
    expect(session?.epoch).toBe(2)

    const inferredAccessOnly = parseCommunitySession({
      user: { id: 'user-2', username: 'no-refresh', displayName: null, avatarUrl: null, role: 'admin' },
      accessToken: 'access-only',
      expiresAt: 500,
      epoch: 1,
    })
    expect(inferredAccessOnly?.sessionMode).toBe('access_token_only')
    expect(inferredAccessOnly?.reauthPath).toBe('/api/studio/handoff')

    expect(parseCommunitySession({ accessToken: 'access' })).toBeNull()
    expect(epochStillValid(2, 200, { enforced: true, epoch: 2 })).toBe(true)
    expect(epochStillValid(2, 200, { enforced: true, epoch: 3 })).toBe(false)
    expect(epochStillValid(2, 401, null)).toBe(false)
    expect(epochStillValid(2, 500, { enforced: true, epoch: 2 })).toBe(false)
    expect(epochStillValid(2, 200, { enforced: false })).toBe(true)
  })

  it('parses launch context, sanitizes return_to, preserves ?v= query strings, and builds reauth URL', () => {
    const ctx = readCommunityLaunchContext(
      `#pxlb_nonce=${NONCE}&challenge=spring-jam&group=pixel-club&canvas=64x48&palette=pico-8&theme=Cyber%20Sprite&return_to=/challenges/spring-jam&project=proj-9&remix_from=art-77`,
      '',
      'https://pxlb.fun',
    )
    expect(ctx).toEqual({
      challenge: 'spring-jam',
      group: 'pixel-club',
      canvasWidth: 64,
      canvasHeight: 48,
      canvasLabel: '64×48',
      palette: 'pico-8',
      theme: 'Cyber Sprite',
      returnTo: '/challenges/spring-jam',
      projectId: 'proj-9',
      remixFrom: 'art-77',
    })
    expect(hasCommunityCreationContext(ctx)).toBe(true)
    expect(hasCommunityCreationContext({ returnTo: '/feed' })).toBe(false)
    expect(mergeCommunityLaunchContext(ctx, { group: 'updated-club' })?.group).toBe('updated-club')

    expect(sanitizeCommunityReturnTo('/challenges/spring?tab=entries', 'https://pxlb.fun')).toBe(
      '/challenges/spring?tab=entries',
    )
    expect(sanitizeCommunityReturnTo('https://pxlb.fun/groups/club', 'https://pxlb.fun')).toBe(
      'https://pxlb.fun/groups/club',
    )
    expect(sanitizeCommunityReturnTo('//evil.com/steal', 'https://pxlb.fun')).toBeNull()
    expect(sanitizeCommunityReturnTo('javascript:alert(1)', 'https://pxlb.fun')).toBeNull()
    expect(sanitizeCommunityReturnTo('https://evil.com/phish', 'https://pxlb.fun')).toBeNull()
    expect(communityReturnUrl('/challenges/spring', 'https://pxlb.fun')).toBe(
      'https://pxlb.fun/challenges/spring',
    )
    expect(resolveCommunityResultUrl('/p/post-99?v=1700000001', 'https://pxlb.fun')).toBe(
      'https://pxlb.fun/p/post-99?v=1700000001',
    )
    expect(resolveCommunityResultUrl('https://pxlb.fun/creation/1', 'https://pxlb.fun')).toBe(
      'https://pxlb.fun/creation/1',
    )
    expect(resolveCommunityResultUrl('https://example.invalid/phish', 'https://pxlb.fun')).toBeNull()
    const reauth = communityReauthUrl({ reauthPath: '/api/studio/handoff' }, ctx)
    expect(reauth).toContain('/api/studio/handoff?')
    expect(reauth).toContain('challenge=spring-jam')
    expect(reauth).toContain('project=proj-9')
  })

  it('extracts colorUsage from opaque pixels and builds publish FormData without document internals', () => {
    const body = buildPublishForm({
      title: 'Ada',
      caption: 'hi',
      projectId: 'project-12345678',
      epoch: 4,
      png: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
    })
    expect([...body.keys()].sort()).toEqual(['caption', 'cover', 'epoch', 'projectId', 'title'])
    expect(body.get('epoch')).toBe('4')
    expect(JSON.stringify([...body.keys()])).not.toMatch(/document|frames|layers|cels/)

    const pixels = new Uint8ClampedArray([
      255, 0, 0, 255,
      255, 0, 0, 255,
      0, 255, 0, 255,
      0, 0, 0, 0,
    ])
    const usage = computeColorUsageFromPixels(pixels)
    expect(usage.totalOpaquePixels).toBe(3)
    expect(usage.uniqueColors).toBe(2)
    expect(usage.colors[0]?.hex).toBe('#ff0000')
    expect(normalizePublishTags(' #Pixel Art, Sprite, pixel-art ')).toEqual(['pixel-art', 'sprite'])

    const fullBody = buildPublishForm({
      title: 'Ada',
      caption: 'hi',
      projectId: 'project-12345678',
      epoch: 4,
      png: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
      tags: 'pixel-art, sprite',
      colorUsage: usage,
      allowPngDownload: true,
      forkedFrom: 'art-1',
      challengeId: 'challenge-2',
      groupId: 'group-3',
    })
    expect([...fullBody.keys()].sort()).toEqual([
      'allowPngDownload',
      'caption',
      'challengeSlug',
      'colorUsage',
      'cover',
      'epoch',
      'forkedFrom',
      'groupSlug',
      'projectId',
      'tags',
      'title',
    ])
    expect(fullBody.get('allowPngDownload')).toBe('true')
    expect(fullBody.get('tags')).toBe('["pixel-art","sprite"]')

    const dualBody = buildPublishForm({
      title: 'Ada3D',
      caption: 'dual output',
      projectId: 'project-12345678',
      epoch: 5,
      png: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
      outputMode: 'both',
      glb: new Blob([new Uint8Array([0x67, 0x6c, 0x54, 0x46])], { type: 'model/gltf-binary' }),
      threeDSettings: {
        mode: 'extruded',
        extrusionDepth: 1.5,
        layerSpacing: 0.7,
        bevel: true,
        finish: 'satin',
        roughness: 0.42,
        metalness: 0.08,
      },
    })
    expect([...dualBody.keys()].sort()).toEqual([
      'caption',
      'cover',
      'epoch',
      'model3d',
      'outputMode',
      'projectId',
      'threeDSettings',
      'title',
    ])
    expect(dualBody.get('outputMode')).toBe('both')
    expect(JSON.stringify([...dualBody.keys()])).not.toMatch(/document|frames|layers|cels/)
  })
})
