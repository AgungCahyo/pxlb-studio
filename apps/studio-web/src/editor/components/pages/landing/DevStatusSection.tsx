import type { PreviewFeedbackCopy } from './previewFeedbackCopy'

export function DevStatusSection({
  copy,
  onJumpToFeedback,
}: {
  readonly copy: PreviewFeedbackCopy
  readonly onJumpToFeedback: () => void
}) {
  const { statusSection } = copy

  return (
    <section
      className="pxlb-landmark pxlb-landmark-status"
      id="dev-status"
      aria-label={statusSection.title}
      data-testid="landing-dev-status"
    >
      <div className="pxlb-container">
        <div className="pxlb-world-plate pxlb-plate-status">
          <div className="pxlb-landmark-head">
            <div>
              <p className="pxlb-section-kicker">{statusSection.kicker}</p>
              <h2>{statusSection.title}</h2>
              <p className="pxlb-section-lead">{statusSection.lead}</p>
            </div>
            <button
              type="button"
              className="pxlb-btn pxlb-btn-ink-outline"
              data-testid="status-jump-feedback"
              onClick={onJumpToFeedback}
            >
              {copy.heroFeedbackCta}
            </button>
          </div>

          <div className="pxlb-status-grid">
            {statusSection.columns.map((col) => (
              <article
                key={col.id}
                className={`pxlb-status-card is-${col.id}`}
                data-testid={`status-tier-${col.id}`}
              >
                <div className="pxlb-status-card-head">
                  <span className={`pxlb-maturity-tag is-${col.id}`}>{col.badge}</span>
                  <h3>{col.heading}</h3>
                  <p>{col.summary}</p>
                </div>
                <ul className="pxlb-status-list">
                  {col.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="pxlb-limitations-box" data-testid="known-limitations-box">
            <h3>{statusSection.limitationsHeading}</h3>
            <ul className="pxlb-limitations-list">
              {statusSection.limitations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
