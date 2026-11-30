import { useState } from 'react'
import { useCommunityBridge } from '../../community/useCommunityBridge'

export function CommunityBridge({
  projectId,
  title,
  width,
  height,
  pixels,
}: {
  readonly projectId: string
  readonly title: string
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
}) {
  const community = useCommunityBridge()
  const [open, setOpen] = useState(false)
  const [caption, setCaption] = useState('')
  const name = community.session?.user.displayName || community.session?.user.username

  return (
    <div className="community-bridge" data-testid="community-bridge">
      <a className="mini-button" data-testid="community-home" href={community.homeUrl}>
        PXLB
      </a>
      {community.session ? (
        <>
          <span data-testid="community-user">{name}</span>
          <button type="button" className="mini-button" data-testid="community-publish" onClick={() => setOpen(true)}>
            Publish
          </button>
          <button type="button" className="mini-button" data-testid="community-logout" onClick={community.logout}>
            Sign out
          </button>
        </>
      ) : (
        <a className="mini-button" data-testid="community-login" href={community.loginUrl}>
          Sign in
        </a>
      )}
      {community.status ? <span data-testid="community-status">{community.status}</span> : null}
      {open ? (
        <form
          className="new-document bevel-panel"
          data-testid="community-publish-dialog"
          onSubmit={(event) => {
            event.preventDefault()
            void community.publish({ projectId, title: title.trim() || 'Untitled', caption, width, height, pixels })
            setOpen(false)
          }}
        >
          <label>
            Caption
            <input
              data-testid="community-caption"
              value={caption}
              maxLength={500}
              onChange={(event) => setCaption(event.target.value)}
            />
          </label>
          <button type="submit" className="button button-accent" data-testid="community-publish-confirm">
            Publish to PXLB
          </button>
        </form>
      ) : null}
    </div>
  )
}
