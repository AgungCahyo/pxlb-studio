import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../../icons'
import { encodePng } from '../../export'
import { computeColorUsageFromPixels } from '../../community/publishForm'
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
  const [tagsInput, setTagsInput] = useState('')
  const [allowPngDownload, setAllowPngDownload] = useState(true)
  const [attachChallenge, setAttachChallenge] = useState(true)
  const [attachGroup, setAttachGroup] = useState(true)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const name = community.session?.user.displayName || community.session?.user.username
  const ctx = community.launchContext

  const colorUsage = useMemo(
    () => (open ? computeColorUsageFromPixels(pixels, 16) : null),
    [open, pixels],
  )

  useEffect(() => {
    if (!open) return
    setPublishTitle(title.trim() || 'Untitled')
    setAttachChallenge(Boolean(ctx?.challenge))
    setAttachGroup(Boolean(ctx?.group))
  }, [open, title, ctx?.challenge, ctx?.group])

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
      {community.returnUrl ? (
        <a
          className="mini-button"
          data-testid="community-return"
          href={community.returnUrl}
          rel="noopener noreferrer"
        >
          ← Back to PXLB
        </a>
      ) : null}
      {ctx?.challenge ? (
        <span className="community-context-chip" data-testid="community-context-challenge">
          Challenge: {ctx.challenge}
        </span>
      ) : null}
      {ctx?.group ? (
        <span className="community-context-chip" data-testid="community-context-group">
          Group: {ctx.group}
        </span>
      ) : null}
      {community.reauthRequired ? (
        <span className="community-reauth-inline" data-testid="community-reauth-banner" role="status">
          <span>{community.reauthRequired === 'revoked' ? 'Session revoked' : 'Session expired'}</span>
          <a
            className="mini-button button-accent"
            data-testid="community-reauth"
            href={community.reauthUrl}
          >
            Re-auth
          </a>
        </span>
      ) : null}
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
      ) : !community.reauthRequired ? (
        <a className="mini-button" data-testid="community-login" href={community.loginUrl}>
          {t('community.signIn')}
        </a>
      ) : null}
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
                <Icon name="close" />
              </button>
            </header>

            {community.reauthRequired ? (
              <div className="portal-error-banner community-modal-reauth" data-testid="community-modal-reauth" role="alert">
                <p>
                  {community.reauthRequired === 'revoked'
                    ? 'Your PXLB session was revoked. Sign in again to publish — your local canvas in IndexedDB stays safe.'
                    : 'Your PXLB session expired. Sign in again to publish — your local canvas in IndexedDB stays safe.'}
                </p>
                <a
                  href={community.reauthUrl}
                  className="button button-accent"
                  data-testid="community-modal-reauth-link"
                >
                  Re-authenticate with PXLB
                </a>
              </div>
            ) : null}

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
                {community.publishedChallengeUrl ? (
                  <a
                    href={community.publishedChallengeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="button"
                    data-testid="community-published-challenge-link"
                  >
                    View Challenge Entry ↗
                  </a>
                ) : null}
                {community.publishedGroupUrl ? (
                  <a
                    href={community.publishedGroupUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="button"
                    data-testid="community-published-group-link"
                  >
                    View Group Post ↗
                  </a>
                ) : null}
                {community.returnUrl ? (
                  <a
                    href={community.returnUrl}
                    rel="noopener noreferrer"
                    className="button"
                    data-testid="community-published-return-link"
                  >
                    ← Back to PXLB
                  </a>
                ) : null}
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
                    tags: tagsInput,
                    allowPngDownload,
                    forkedFrom: ctx?.remixFrom ?? null,
                    challengeId: attachChallenge && ctx?.challenge ? ctx.challenge : null,
                    groupId: attachGroup && ctx?.group ? ctx.group : null,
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
                  <div className="community-preview-meta">
                    <span className="tabular panel-note">
                      {width}×{height} px · 1× PNG cover only (editable layers stay in IndexedDB)
                    </span>
                    {colorUsage && colorUsage.uniqueColors > 0 ? (
                      <div className="community-color-usage" data-testid="community-color-usage">
                        <span className="panel-note tabular">{colorUsage.uniqueColors} colors</span>
                        <div className="community-color-swatches">
                          {colorUsage.colors.slice(0, 8).map((entry) => (
                            <span
                              key={entry.hex}
                              className="community-color-dot"
                              title={`${entry.hex} (${entry.percentage}%)`}
                              style={{ backgroundColor: entry.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>

                {ctx?.remixFrom || ctx?.challenge || ctx?.group ? (
                  <div className="community-context-box" data-testid="community-publish-context">
                    {ctx.remixFrom ? (
                      <span className="community-context-chip" data-testid="community-remix-pill">
                        Remix of: {ctx.remixFrom}
                      </span>
                    ) : null}
                    {ctx.challenge ? (
                      <label className="community-check-row">
                        <input
                          type="checkbox"
                          data-testid="community-attach-challenge"
                          checked={attachChallenge}
                          onChange={(e) => setAttachChallenge(e.target.checked)}
                        />
                        <span>Submit to Challenge ({ctx.challenge})</span>
                      </label>
                    ) : null}
                    {ctx.group ? (
                      <label className="community-check-row">
                        <input
                          type="checkbox"
                          data-testid="community-attach-group"
                          checked={attachGroup}
                          onChange={(e) => setAttachGroup(e.target.checked)}
                        />
                        <span>Post to Group ({ctx.group})</span>
                      </label>
                    ) : null}
                  </div>
                ) : null}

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

                <label className="create-field">
                  <span>Tags (comma separated)</span>
                  <input
                    data-testid="community-tags"
                    placeholder="pixel-art, sprite, retro"
                    value={tagsInput}
                    maxLength={160}
                    onChange={(event) => setTagsInput(event.target.value)}
                  />
                </label>

                <label className="community-check-row">
                  <input
                    type="checkbox"
                    data-testid="community-allow-download"
                    checked={allowPngDownload}
                    onChange={(event) => setAllowPngDownload(event.target.checked)}
                  />
                  <span>Allow 1× PNG cover download on PXLB Community</span>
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
