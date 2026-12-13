import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
} from 'react'
import {
  FEEDBACK_AREAS,
  FEEDBACK_CATEGORIES,
  FEEDBACK_LIMITS,
  processFeedbackAttachmentFile,
  validateFeedbackDraft,
  type FeedbackArea,
  type FeedbackCategory,
  type FeedbackDraftInput,
  type FeedbackEnvironmentSummary,
  type FeedbackValidationIssue,
  type ProcessedFeedbackAttachment,
} from '../../../feedback/feedbackSchema'
import {
  buildLocalFeedbackExportJson,
  classifyFeedbackSubmissionError,
  submitPreviewFeedback,
  testFeedbackFirestoreConnection,
  type FeedbackSubmitErrorKind,
  type SubmitFeedbackResult,
} from '../../../feedback/feedbackService'
import type { StudioLocale } from '../../../locale'
import type { StudioTheme } from '../../../themeColors'
import type { PreviewFeedbackCopy } from './previewFeedbackCopy'

function readViewportSummary(): string {
  if (typeof window === 'undefined') return 'unknown'
  return `${window.innerWidth}x${window.innerHeight}`
}

function readUserAgentSummary(): string {
  if (typeof navigator === 'undefined') return 'unknown'
  return navigator.userAgent.replace(/\s+/g, ' ').slice(0, FEEDBACK_LIMITS.userAgentSummaryMaxLength)
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
}

export function PreviewFeedbackSection({
  copy,
  locale,
  theme,
}: {
  readonly copy: PreviewFeedbackCopy
  readonly locale: StudioLocale
  readonly theme?: StudioTheme | undefined
}) {
  const { feedbackSection } = copy
  const formId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [category, setCategory] = useState<FeedbackCategory>('bug')
  const [title, setTitle] = useState('')
  const [area, setArea] = useState<FeedbackArea>('general')
  const [description, setDescription] = useState('')
  const [showReproFields, setShowReproFields] = useState(false)
  const [reproSteps, setReproSteps] = useState('')
  const [expectedBehavior, setExpectedBehavior] = useState('')
  const [actualBehavior, setActualBehavior] = useState('')
  const [contact, setContact] = useState('')
  const [includeEnvironment, setIncludeEnvironment] = useState(true)
  const [showEnvDetails, setShowEnvDetails] = useState(false)
  const [attachments, setAttachments] = useState<ProcessedFeedbackAttachment[]>([])
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const [validationIssues, setValidationIssues] = useState<readonly FeedbackValidationIssue[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitResult, setSubmitResult] = useState<SubmitFeedbackResult | null>(null)
  const [submittedCategory, setSubmittedCategory] = useState<FeedbackCategory>('bug')
  const [submitErrorKind, setSubmitErrorKind] = useState<FeedbackSubmitErrorKind | null>(null)

  useEffect(() => {
    void testFeedbackFirestoreConnection()
  }, [])

  const environmentSummary: FeedbackEnvironmentSummary = {
    viewport: readViewportSummary(),
    locale,
    theme: theme ?? 'retro-dark',
    userAgentSummary: readUserAgentSummary(),
    appSurface: 'landing-dev-preview',
  }

  const currentDraft: FeedbackDraftInput = {
    category,
    title,
    description,
    area,
    reproSteps,
    expectedBehavior,
    actualBehavior,
    contact,
    includeEnvironment,
    environment: environmentSummary,
    previewVersion: 'dev-preview-2026.12',
    sourceRoute: '/',
  }

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList)
    if (incoming.length === 0) return

    setAttachmentError(null)
    let remainingSlots = FEEDBACK_LIMITS.maxAttachments - attachments.length
    if (remainingSlots <= 0) {
      setAttachmentError(feedbackSection.attachmentErrors.tooMany)
      return
    }

    const added: ProcessedFeedbackAttachment[] = []
    for (const file of incoming) {
      if (remainingSlots <= 0) {
        setAttachmentError(feedbackSection.attachmentErrors.tooMany)
        break
      }
      const processed = await processFeedbackAttachmentFile(file)
      if (!processed.ok) {
        if (processed.reason === 'unsupported_type') {
          setAttachmentError(feedbackSection.attachmentErrors.unsupportedType)
        } else if (processed.reason === 'file_too_large') {
          setAttachmentError(feedbackSection.attachmentErrors.tooLarge)
        } else {
          setAttachmentError(feedbackSection.attachmentErrors.decodeFailed)
        }
        continue
      }
      added.push(processed.attachment)
      remainingSlots -= 1
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, FEEDBACK_LIMITS.maxAttachments))
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDraggingFiles(false)
    if (event.dataTransfer.files.length > 0) {
      void handleFilesSelected(event.dataTransfer.files)
    }
  }

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(event.clipboardData?.items ?? [])
    const pastedFiles: File[] = []
    for (const item of items) {
      if (item.kind === 'file') {
        const f = item.getAsFile()
        if (f) pastedFiles.push(f)
      }
    }
    if (pastedFiles.length > 0) {
      event.preventDefault()
      void handleFilesSelected(pastedFiles)
    }
  }

  const handleRemoveAttachment = (attachmentId: string) => {
    setAttachments((prev) => prev.filter((item) => item.attachmentId !== attachmentId))
    setAttachmentError(null)
  }

  const executeSubmit = async () => {
    const issues = validateFeedbackDraft(currentDraft, attachments)
    setValidationIssues(issues)
    setSubmitErrorKind(null)
    if (issues.length > 0) {
      return
    }

    setIsSubmitting(true)
    try {
      const result = await submitPreviewFeedback(currentDraft, attachments)
      setSubmittedCategory(category)
      setSubmitResult(result)
    } catch (error) {
      const classified = classifyFeedbackSubmissionError(error)
      setSubmitErrorKind(classified.kind)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!isSubmitting) {
      void executeSubmit()
    }
  }

  const handleResetAfterSuccess = () => {
    setSubmitResult(null)
    setSubmitErrorKind(null)
    setValidationIssues([])
    setTitle('')
    setDescription('')
    setReproSteps('')
    setExpectedBehavior('')
    setActualBehavior('')
    setAttachments([])
    setAttachmentError(null)
  }

  const handleDownloadReportCopy = () => {
    const json = buildLocalFeedbackExportJson(currentDraft, attachments)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pxlb-feedback-${Date.now()}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const titleIssue = validationIssues.find((issue) => issue.field === 'title')
  const descriptionIssue = validationIssues.find((issue) => issue.field === 'description')
  const reproExpanded = category === 'bug' || showReproFields

  return (
    <section
      className="pxlb-landmark pxlb-landmark-feedback"
      id="preview-feedback"
      aria-label={feedbackSection.title}
      data-testid="landing-feedback-section"
    >
      <div className="pxlb-container">
        <div className="pxlb-world-plate pxlb-plate-feedback">
          <div className="pxlb-editorial-head">
            <p className="pxlb-section-kicker">{feedbackSection.kicker}</p>
            <h2>{feedbackSection.title}</h2>
            <p className="pxlb-section-lead">{feedbackSection.lead}</p>
            <p className="pxlb-mono-micro pxlb-no-account-note">{feedbackSection.noAccountBadge}</p>
          </div>

          {submitResult ? (
            <div
              className="pxlb-feedback-confirmation"
              role="status"
              aria-live="polite"
              data-testid="feedback-confirmation"
            >
              <p className="pxlb-section-kicker">{feedbackSection.successHeading}</p>
              <h3>{feedbackSection.successHeading}</h3>
              <p>{feedbackSection.successBody}</p>
              <dl className="pxlb-confirmation-meta">
                <div>
                  <dt>{feedbackSection.successRefLabel}</dt>
                  <dd className="tabular" data-testid="feedback-reference-id">
                    {submitResult.feedbackId}
                  </dd>
                </div>
                <div>
                  <dt>{feedbackSection.successCategoryLabel}</dt>
                  <dd>{feedbackSection.categories[submittedCategory].label}</dd>
                </div>
                <div>
                  <dt>{feedbackSection.successAttachmentsLabel}</dt>
                  <dd className="tabular">{submitResult.attachmentCount}</dd>
                </div>
                <div>
                  <dt>{feedbackSection.successTimeLabel}</dt>
                  <dd className="tabular">{submitResult.submittedAtIso.slice(0, 19).replace('T', ' ')} UTC</dd>
                </div>
              </dl>
              <button
                type="button"
                className="pxlb-btn pxlb-btn-ink"
                data-testid="feedback-submit-another"
                onClick={handleResetAfterSuccess}
              >
                {feedbackSection.submitAnotherLabel}
              </button>
            </div>
          ) : (
            <form
              className="pxlb-feedback-form"
              onSubmit={handleSubmit}
              noValidate
              data-testid="preview-feedback-form"
            >
              {validationIssues.length > 0 ? (
                <div className="pxlb-feedback-alert is-warning" role="alert" data-testid="feedback-validation-alert">
                  <strong>{feedbackSection.validationSummary}</strong>
                  <ul>
                    {titleIssue ? (
                      <li>
                        {titleIssue.code === 'required'
                          ? feedbackSection.validationErrors.titleRequired
                          : feedbackSection.validationErrors.titleShort}
                      </li>
                    ) : null}
                    {descriptionIssue ? (
                      <li>
                        {descriptionIssue.code === 'required'
                          ? feedbackSection.validationErrors.descRequired
                          : feedbackSection.validationErrors.descShort}
                      </li>
                    ) : null}
                  </ul>
                </div>
              ) : null}

              {submitErrorKind ? (
                <div className="pxlb-feedback-alert is-error" role="alert" data-testid="feedback-error-alert">
                  <strong>{feedbackSection.errorHeading}</strong>
                  <p>
                    {submitErrorKind === 'permission-denied'
                      ? feedbackSection.errorPermissionBody
                      : submitErrorKind === 'offline'
                        ? feedbackSection.errorOfflineBody
                        : submitErrorKind === 'quota'
                          ? feedbackSection.errorQuotaBody
                          : feedbackSection.errorGenericBody}
                  </p>
                  <div className="pxlb-error-recovery-actions">
                    <button
                      type="button"
                      className="pxlb-btn pxlb-btn-ink"
                      data-testid="feedback-retry-btn"
                      onClick={() => void executeSubmit()}
                      disabled={isSubmitting}
                    >
                      {feedbackSection.retryLabel}
                    </button>
                    <button
                      type="button"
                      className="pxlb-btn pxlb-btn-ink-outline"
                      data-testid="feedback-download-fallback"
                      onClick={handleDownloadReportCopy}
                    >
                      {feedbackSection.downloadFallbackLabel}
                    </button>
                  </div>
                </div>
              ) : null}

              <fieldset className="pxlb-feedback-fieldset">
                <legend>{feedbackSection.categoryLabel}</legend>
                <div className="pxlb-category-grid" role="radiogroup" aria-label={feedbackSection.categoryLabel}>
                  {FEEDBACK_CATEGORIES.map((cat) => {
                    const active = category === cat
                    const meta = feedbackSection.categories[cat]
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`pxlb-category-card ${active ? 'is-active' : ''}`}
                        data-testid={`feedback-category-${cat}`}
                        onClick={() => setCategory(cat)}
                      >
                        <strong>{meta.label}</strong>
                        <span>{meta.hint}</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              <div className="pxlb-feedback-row">
                <div className="pxlb-field-group">
                  <label htmlFor={`${formId}-title`}>
                    <span>{feedbackSection.titleLabel}</span>
                    <span className="pxlb-char-count tabular">
                      {title.length}/{FEEDBACK_LIMITS.titleMaxLength}
                    </span>
                  </label>
                  <input
                    id={`${formId}-title`}
                    name="title"
                    type="text"
                    required
                    maxLength={FEEDBACK_LIMITS.titleMaxLength}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={feedbackSection.titlePlaceholder}
                    aria-invalid={titleIssue ? 'true' : undefined}
                    data-testid="feedback-title-input"
                  />
                </div>

                <div className="pxlb-field-group">
                  <label htmlFor={`${formId}-area`}>
                    <span>{feedbackSection.areaLabel}</span>
                  </label>
                  <select
                    id={`${formId}-area`}
                    name="area"
                    value={area}
                    onChange={(event) => setArea(event.target.value as FeedbackArea)}
                    data-testid="feedback-area-select"
                  >
                    {FEEDBACK_AREAS.map((areaKey) => (
                      <option key={areaKey} value={areaKey}>
                        {feedbackSection.areas[areaKey]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pxlb-field-group">
                <label htmlFor={`${formId}-description`}>
                  <span>{feedbackSection.descriptionLabel}</span>
                  <span className="pxlb-char-count tabular">
                    {description.length}/{FEEDBACK_LIMITS.descriptionMaxLength}
                  </span>
                </label>
                <textarea
                  id={`${formId}-description`}
                  name="description"
                  rows={5}
                  required
                  maxLength={FEEDBACK_LIMITS.descriptionMaxLength}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={feedbackSection.descriptionPlaceholder}
                  aria-invalid={descriptionIssue ? 'true' : undefined}
                  data-testid="feedback-description-input"
                />
              </div>

              <div className="pxlb-repro-block">
                <div className="pxlb-repro-head">
                  <span className="pxlb-mono-micro">{feedbackSection.bugDetailsHeading}</span>
                  {category !== 'bug' ? (
                    <button
                      type="button"
                      className="pxlb-link-btn"
                      onClick={() => setShowReproFields((prev) => !prev)}
                      data-testid="feedback-toggle-repro"
                    >
                      {showReproFields
                        ? feedbackSection.bugDetailsToggleHide
                        : feedbackSection.bugDetailsToggleShow}
                    </button>
                  ) : null}
                </div>

                {reproExpanded ? (
                  <div className="pxlb-repro-fields">
                    <div className="pxlb-field-group">
                      <label htmlFor={`${formId}-repro`}>{feedbackSection.reproLabel}</label>
                      <textarea
                        id={`${formId}-repro`}
                        name="reproSteps"
                        rows={3}
                        maxLength={FEEDBACK_LIMITS.reproStepsMaxLength}
                        value={reproSteps}
                        onChange={(event) => setReproSteps(event.target.value)}
                        placeholder={feedbackSection.reproPlaceholder}
                        data-testid="feedback-repro-input"
                      />
                    </div>
                    <div className="pxlb-feedback-row">
                      <div className="pxlb-field-group">
                        <label htmlFor={`${formId}-expected`}>{feedbackSection.expectedLabel}</label>
                        <input
                          id={`${formId}-expected`}
                          name="expectedBehavior"
                          type="text"
                          maxLength={FEEDBACK_LIMITS.expectedBehaviorMaxLength}
                          value={expectedBehavior}
                          onChange={(event) => setExpectedBehavior(event.target.value)}
                          placeholder={feedbackSection.expectedPlaceholder}
                          data-testid="feedback-expected-input"
                        />
                      </div>
                      <div className="pxlb-field-group">
                        <label htmlFor={`${formId}-actual`}>{feedbackSection.actualLabel}</label>
                        <input
                          id={`${formId}-actual`}
                          name="actualBehavior"
                          type="text"
                          maxLength={FEEDBACK_LIMITS.actualBehaviorMaxLength}
                          value={actualBehavior}
                          onChange={(event) => setActualBehavior(event.target.value)}
                          placeholder={feedbackSection.actualPlaceholder}
                          data-testid="feedback-actual-input"
                        />
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Screenshot & Diagnostic File Attachments */}
              <div
                className={`pxlb-attachment-zone ${isDraggingFiles ? 'is-dragging' : ''}`}
                onDragOver={(event) => {
                  event.preventDefault()
                  setIsDraggingFiles(true)
                }}
                onDragLeave={() => setIsDraggingFiles(false)}
                onDrop={handleDrop}
                onPaste={handlePaste}
              >
                <div className="pxlb-attachment-head">
                  <div>
                    <label htmlFor={`${formId}-files`}>{feedbackSection.attachmentsLabel}</label>
                    <p>{feedbackSection.attachmentsHint}</p>
                  </div>
                  <button
                    type="button"
                    className="pxlb-btn pxlb-btn-ink-outline"
                    disabled={attachments.length >= FEEDBACK_LIMITS.maxAttachments}
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="feedback-attach-btn"
                  >
                    {feedbackSection.attachmentsBrowse}
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  id={`${formId}-files`}
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif,.txt,.log,.json"
                  className="pxlb-sr-only"
                  data-testid="feedback-file-input"
                  onChange={(event) => {
                    if (event.target.files) {
                      void handleFilesSelected(event.target.files)
                    }
                    event.target.value = ''
                  }}
                />

                <p className="pxlb-attachment-drop-hint">{feedbackSection.attachmentsDropCta}</p>

                {attachmentError ? (
                  <p className="pxlb-field-error" role="alert" data-testid="feedback-attachment-error">
                    {attachmentError}
                  </p>
                ) : null}

                {attachments.length > 0 ? (
                  <ul className="pxlb-attachment-list" data-testid="feedback-attachment-list">
                    {attachments.map((att) => (
                      <li key={att.attachmentId} className="pxlb-attachment-item">
                        <div className="pxlb-attachment-thumb">
                          {att.mimeType.startsWith('image/') ? (
                            <img src={att.dataUrl} alt={att.fileName} />
                          ) : (
                            <span className="pxlb-mono-micro">{att.mimeType === 'application/json' ? 'JSON' : 'LOG'}</span>
                          )}
                        </div>
                        <div className="pxlb-attachment-meta">
                          <strong>{att.fileName}</strong>
                          <span>
                            {formatByteSize(att.byteSize)}
                            {att.width > 0 && att.height > 0 ? ` · ${att.width}×${att.height}` : ''}
                            {att.compressed ? ` · ${feedbackSection.attachmentsCompressedTag}` : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="pxlb-attachment-remove"
                          onClick={() => handleRemoveAttachment(att.attachmentId)}
                          data-testid={`feedback-remove-attachment-${att.attachmentId}`}
                          aria-label={`${feedbackSection.attachmentsRemove}: ${att.fileName}`}
                        >
                          {feedbackSection.attachmentsRemove}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              {/* Optional Contact & Environment Snapshot */}
              <div className="pxlb-feedback-row">
                <div className="pxlb-field-group">
                  <label htmlFor={`${formId}-contact`}>{feedbackSection.contactLabel}</label>
                  <input
                    id={`${formId}-contact`}
                    name="contact"
                    type="text"
                    maxLength={FEEDBACK_LIMITS.contactMaxLength}
                    value={contact}
                    onChange={(event) => setContact(event.target.value)}
                    placeholder={feedbackSection.contactPlaceholder}
                    data-testid="feedback-contact-input"
                  />
                  <span className="pxlb-field-hint">{feedbackSection.contactHint}</span>
                </div>

                <div className="pxlb-env-opt-card">
                  <label className="pxlb-checkbox-row" htmlFor={`${formId}-include-env`}>
                    <input
                      id={`${formId}-include-env`}
                      type="checkbox"
                      checked={includeEnvironment}
                      onChange={(event) => setIncludeEnvironment(event.target.checked)}
                      data-testid="feedback-env-checkbox"
                    />
                    <span>{feedbackSection.envCheckboxLabel}</span>
                  </label>
                  <button
                    type="button"
                    className="pxlb-link-btn"
                    onClick={() => setShowEnvDetails((prev) => !prev)}
                    aria-expanded={showEnvDetails}
                  >
                    {feedbackSection.envPreviewToggle}
                  </button>
                  {showEnvDetails ? (
                    <pre className="pxlb-env-preview">{JSON.stringify(environmentSummary, null, 2)}</pre>
                  ) : null}
                </div>
              </div>

              <div className="pxlb-privacy-notice" data-testid="feedback-privacy-notice">
                <strong>{feedbackSection.privacyHeading}</strong>
                <p>{feedbackSection.privacyBody}</p>
              </div>

              <div className="pxlb-feedback-submit-row">
                <button
                  type="submit"
                  className="pxlb-btn pxlb-btn-primary"
                  disabled={isSubmitting}
                  data-testid="feedback-submit-btn"
                >
                  {isSubmitting ? feedbackSection.submittingLabel : feedbackSection.submitLabel}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  )
}
