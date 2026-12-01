import { describe, expect, it } from 'vitest'
import {
  epochStillValid,
  parseCommunitySession,
  resolveCommunityOrigin,
  resolveStudioOrigin,
  readHandoffNonce,
  readLoggedOut,
  stripCommunityHash,
  stripCommunityParams,
} from './contract'
import { buildPublishForm } from './publishForm'

const NONCE = '11111111-1111-4111-8111-111111111111'

describe('PXLB community session contract', () => {
  it('reads a fragment nonce and drops codes from the address', () => {
    expect(readHandoffNonce(`#pxlb_nonce=${NONCE}`)).toBe(NONCE)
    expect(readHandoffNonce(`?pxlb_code=${'a'.repeat(80)}`)).toBeNull()
    expect(stripCommunityHash(`#pxlb_nonce=${NONCE}&panel=1`)).toBe('#panel=1')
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

  it('keeps profile identity and rejects a payload without a user id', () => {
    const session = parseCommunitySession({
      user: { id: 'user-1', username: 'ada', displayName: 'Ada', avatarUrl: null, role: 'member' },
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresAt: 10,
      epoch: 2,
    })
    expect(session?.user.username).toBe('ada')
    expect(session?.epoch).toBe(2)
    expect(parseCommunitySession({ accessToken: 'access' })).toBeNull()
    expect(epochStillValid(2, 200, { enforced: true, epoch: 2 })).toBe(true)
    expect(epochStillValid(2, 200, { enforced: true, epoch: 3 })).toBe(false)
    expect(epochStillValid(2, 401, null)).toBe(false)
    expect(epochStillValid(2, 200, { enforced: false })).toBe(true)
  })

  it('sends a cover and epoch, not the editable project', () => {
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
  })
})
