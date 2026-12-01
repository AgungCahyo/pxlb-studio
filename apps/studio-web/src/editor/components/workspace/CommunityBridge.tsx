import { useEffect, useState } from 'react'
import { encodePng } from '../../export'
import { useCommunityBridge, type CommunityBridgeController } from '../../community/useCommunityBridge'
import { useStudioText } from '../../localeContext'

export function CommunityBridge({
  projectId,
  title,
  width,
  height,
  pixels,
  bridge,
}: {
  readonly projectId: string
  readonly title: string
  readonly width: number
  readonly height: number
  readonly pixels: Uint8ClampedArray
  readonly bridge?: CommunityBridgeController
}) {
  const t = useStudioText()
  const fallbackBridge = useCommunityBridge()
  const community = bridge ?? fallbackBridge
  const [open, setOpen] = useState(false)
  const [publishTitle, setPublishTitle] = useState(title)
  const [caption, setCaption] = useState('')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const name = community.session?.user.displayName || community.session?.user.username

  useEffect(() => {
    if (!open) return
    setPublishTitle(title.trim() || 'Untitled')
  }, [open, title])

  useEffect(() => {
    if (!open) {
      setPreviewUrl(null)
      return
    }
    let cancelled = false
    let createdUrl: string | null = null
    void encodePng(pixels, width, height)
      .then((blob) => {
        if (cancelled) return
        createdUrl = URL.createObjectURL(blob)
        setPreviewUrl(createdUrl)
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(null)
      })
    return () => {
      cancelled = true
      if (createdUrl !== null) URL.revokeObjectURL(createdUrl)
    }
  }, [open, pixels, width, height])

  const closeDialog = () => {
    setOpen(false)
    community.clearPublishState()
  }

  return (
    <div className="community-bridge" data-testid="community-bridge">
      <a
        className="mini-button"
        data-testid="community-home"
        href={community.homeUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        PXLB
      </a>
      {community.session ? (
        <>
          <span data-testid="community-user">{name}</span>
          <button
            type="button"
            className="mini-button"
            data-testid="community-publish"
            onClick={() => {
              community.clearPublishState()
              setOpen(true)
            }}
          >
            {t('community.publish')}
          </button>
          <button
            type="button"
            className="mini-button"
            data-testid="community-logout"
            onClick={community.logout}
          >
            {t('community.signOut')}
          </button>
        </>
      ) : (
        <a className="mini-button" data-testid="community-login" href={community.loginUrl}>
          {t('community.signIn')}
        </a>
      )}
      {community.status ? <span data-testid="community-status">{community.status}</span> : null}

      {open ? (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('community.publishTitle')}
          data-testid="community-publish-dialog"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <div className="portal-modal-card bevel-panel community-publish-modal">
            <header className="portal-modal-head">
              <h2>{t('community.publishTitle')}</h2>
              <button
                type="button"
                className="mini-button"
                data-testid="community-publish-close"
                aria-label="Close publish dialog"
                onClick={closeDialog}
              >
                ✕
              </button>
            </header>

            {community.publishedUrl ? (
              <div className="community-publish-success" data-testid="community-publish-success">
                <p>{t('community.extra.published')}</p>
                <a
                  href={community.publishedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="button button-accent"
                  data-testid="community-published-link"
                >
                  Open on PXLB Community ↗
                </a>
                <button type="button" className="button" onClick={closeDialog}>
                  Done
                </button>
              </div>
            ) : (
              <form
                className="community-publish-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void community.publish({
                    projectId,
                    title: publishTitle.trim() || 'Untitled',
                    caption,
                    width,
                    height,
                    pixels,
                  })
                }}
              >
                <div className="community-preview-card">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={publishTitle}
                      className="community-preview-image"
                      data-testid="community-publish-preview"
                    />
                  ) : (
                    <span className="tabular">
                      {width}×{height}
                    </span>
                  )}
                  <span className="tabular panel-note">
                    {width}×{height} px · Flattened PNG cover only (layers &amp; project files stay private)
                  </span>
                </div>

                <label className="create-field">
                  <span>Title</span>
                  <input
                    data-testid="community-title"
                    value={publishTitle}
                    maxLength={80}
                    onChange={(event) => setPublishTitle(event.target.value)}
                  />
                </label>

                <label className="create-field">
                  <span>{t('community.captionLabel')}</span>
                  <textarea
                    data-testid="community-caption"
                    rows={3}
                    value={caption}
                    maxLength={500}
                    onChange={(event) => setCaption(event.target.value)}
                  />
                </label>

                {community.publishError ? (
                  <p className="portal-error-banner" data-testid="community-publish-error" role="alert">
                    {community.publishError}
                  </p>
                ) : null}

                <div className="community-publish-actions">
                  <button type="button" className="button" onClick={closeDialog}>
                    {t('common.cancel')}
                  </button>
                  <button
                    type="submit"
                    className="button button-accent"
                    data-testid="community-publish-confirm"
                    disabled={community.publishing}
                  >
                    {community.publishing ? 'Publishing…' : t('community.publishTitle')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
