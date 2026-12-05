import { useEffect, useRef, useState } from 'react'
import { Icon } from '../icons'
import { useStudioLocale, useStudioText } from '../localeContext'
import { StudioModal } from './StudioModal'
import {
  DEFAULT_USER_GUIDE_TOPIC,
  articleMatchesUserGuideQuery,
  filterUserGuideTopics,
  getUserGuideThreeDStatus,
  getUserGuideTopics,
  resolveUserGuideTopic,
  type UserGuideTopicId,
} from '../config/userGuide'

interface UserGuideModalProps {
  readonly open: boolean
  readonly initialTopic?: UserGuideTopicId
  readonly threeDEnabled?: boolean
  readonly onOpenShortcutsReference?: () => void
  readonly onClose: () => void
}

function getArticleAnchorId(topicId: UserGuideTopicId, index: number): string {
  return `user-guide-article-${topicId}-${index}`
}

export function UserGuideModal({
  open,
  initialTopic = DEFAULT_USER_GUIDE_TOPIC,
  threeDEnabled,
  onOpenShortcutsReference,
  onClose,
}: UserGuideModalProps) {
  const locale = useStudioLocale()
  const t = useStudioText()
  const [activeTopicId, setActiveTopicId] = useState<UserGuideTopicId>(initialTopic)
  const [query, setQuery] = useState('')
  const bodyRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (open) {
      setActiveTopicId(resolveUserGuideTopic(initialTopic, locale).id)
      setQuery('')
    }
  }, [open, initialTopic, locale])

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = 0
    }
  }, [activeTopicId, query, open])

  if (!open) return null

  const normalizedQuery = query.trim()
  const allTopics = getUserGuideTopics(locale)
  const visibleTopics = filterUserGuideTopics(normalizedQuery, t, locale)
  const displayedTopics =
    normalizedQuery !== ''
      ? visibleTopics
      : [resolveUserGuideTopic(activeTopicId, locale)]
  const threeDStatus = getUserGuideThreeDStatus(threeDEnabled)

  const handleJumpToArticle = (topicId: UserGuideTopicId, index: number) => {
    const container = bodyRef.current
    if (!container) return
    const target = container.querySelector<HTMLElement>(
      `#${getArticleAnchorId(topicId, index)}`,
    )
    if (!target) return
    const offset =
      target.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop
    container.scrollTo({ top: Math.max(0, offset - 8), behavior: 'smooth' })
  }

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      backdropClassName="modal-backdrop"
      backdropTestId="user-guide-modal"
      role="dialog"
      ariaLabel={t('userGuide.modal.aria')}
    >
      <div
        className="user-guide-card bevel-panel"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <header className="user-guide-modal-header">
          <div className="user-guide-modal-titles">
            <h3>{t('userGuide.modal.title')}</h3>
            <p className="user-guide-modal-subtitle">{t('userGuide.modal.subtitle')}</p>
          </div>
          <button
            type="button"
            className="mini-button"
            data-testid="user-guide-close"
            aria-label={t('userGuide.modal.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="user-guide-modal-toolbar">
          <input
            type="search"
            className="user-guide-search"
            data-testid="user-guide-search"
            aria-label={t('userGuide.modal.searchAria')}
            placeholder={t('userGuide.modal.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query !== '' ? (
            <button
              type="button"
              className="mini-button"
              data-testid="user-guide-search-clear"
              onClick={() => setQuery('')}
            >
              {t('settings.searchClear')}
            </button>
          ) : null}
          {onOpenShortcutsReference !== undefined ? (
            <button
              type="button"
              className="button"
              data-testid="user-guide-open-shortcuts"
              onClick={onOpenShortcutsReference}
            >
              {t('settings.userGuide.shortcutsBtn')}
            </button>
          ) : null}
        </div>

        <div className="user-guide-layout">
          <nav
            className="user-guide-sidebar"
            aria-label={t('userGuide.modal.navAria')}
            data-testid="user-guide-nav"
          >
            {allTopics.map((topic) => {
              const isSelected = normalizedQuery === '' && topic.id === activeTopicId
              return (
                <button
                  key={topic.id}
                  type="button"
                  className={`user-guide-nav-item ${isSelected ? 'active' : ''}`}
                  data-testid={`user-guide-nav-${topic.id}`}
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => {
                    setQuery('')
                    setActiveTopicId(topic.id)
                  }}
                >
                  {t(topic.labelKey)}
                </button>
              )
            })}
          </nav>

          <div className="user-guide-body" data-testid="user-guide-body" ref={bodyRef}>
            {displayedTopics.length === 0 ? (
              <p className="studio-empty-state" data-testid="user-guide-empty">
                {t('userGuide.modal.noMatch', { query: normalizedQuery })}
              </p>
            ) : (
              displayedTopics.map((topic) => {
                const matchingArticles =
                  normalizedQuery !== ''
                    ? topic.articles.filter((article) =>
                        articleMatchesUserGuideQuery(article, normalizedQuery),
                      )
                    : topic.articles
                const articlesToRender =
                  matchingArticles.length > 0 ? matchingArticles : topic.articles

                return (
                  <article
                    key={topic.id}
                    className="user-guide-topic-panel"
                    data-testid={`user-guide-section-${topic.id}`}
                  >
                    <header className="user-guide-topic-head">
                      <h4>{t(topic.labelKey)}</h4>
                      <p className="user-guide-topic-summary">{t(topic.summaryKey)}</p>
                    </header>

                    {normalizedQuery === '' && articlesToRender.length > 1 ? (
                      <nav
                        className="user-guide-article-toc"
                        aria-label={t('userGuide.article.sectionsAria')}
                        data-testid={`user-guide-toc-${topic.id}`}
                      >
                        {articlesToRender.map((article, idx) => (
                          <button
                            key={article.heading}
                            type="button"
                            className="user-guide-toc-btn"
                            data-testid={`user-guide-toc-btn-${topic.id}-${idx}`}
                            onClick={() => handleJumpToArticle(topic.id, idx)}
                          >
                            {article.heading}
                          </button>
                        ))}
                      </nav>
                    ) : null}

                    {topic.id === 'workflows3d' ? (
                      <p className="panel-note" data-testid="user-guide-3d-status">
                        {threeDStatus === 'enabled'
                          ? t('userGuide.topic.workflows3d.statusEnabled')
                          : t('userGuide.topic.workflows3d.statusHidden')}
                      </p>
                    ) : null}

                    <div className="user-guide-articles">
                      {articlesToRender.map((article, idx) => (
                        <section
                          key={article.heading}
                          id={getArticleAnchorId(topic.id, idx)}
                          className="user-guide-article"
                        >
                          <h5>{article.heading}</h5>
                          {article.location ? (
                            <div className="user-guide-article-location">
                              <strong>{t('userGuide.article.where')}:</strong>{' '}
                              <span>{article.location}</span>
                            </div>
                          ) : null}
                          <p>{article.body}</p>
                          <ul>
                            {article.items.map((item) => (
                              <li key={item}>{item}</li>
                            ))}
                          </ul>
                          {article.steps && article.steps.length > 0 ? (
                            <div
                              className="user-guide-workflow"
                              data-testid={`user-guide-workflow-${topic.id}-${idx}`}
                            >
                              <strong>{t('userGuide.article.workflow')}</strong>
                              <ol>
                                {article.steps.map((step) => (
                                  <li key={step}>{step}</li>
                                ))}
                              </ol>
                            </div>
                          ) : null}
                          {article.tip ? (
                            <p className="user-guide-tip">
                              <strong>{t('userGuide.article.tip')}:</strong> {article.tip}
                            </p>
                          ) : null}
                        </section>
                      ))}
                    </div>

                    {topic.codeSample ? (
                      <pre className="user-guide-code" data-testid="user-guide-theme-tree">
                        <code>{topic.codeSample}</code>
                      </pre>
                    ) : null}

                    {topic.hasShortcutsAction && onOpenShortcutsReference !== undefined ? (
                      <div className="user-guide-inline-actions">
                        <button
                          type="button"
                          className="mini-button button-accent"
                          data-testid="user-guide-section-shortcuts-btn"
                          onClick={onOpenShortcutsReference}
                        >
                          {t('settings.userGuide.shortcutsBtn')}
                        </button>
                      </div>
                    ) : null}
                  </article>
                )
              })
            )}
          </div>
        </div>
      </div>
    </StudioModal>
  )
}
