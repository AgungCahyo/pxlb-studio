import type { FeedbackArea, FeedbackCategory } from '../../../feedback/feedbackSchema'
import type { StudioLocale } from '../../../locale'
import { PREVIEW_FEEDBACK_ASIA } from './previewFeedbackLocalesAsia'
import { PREVIEW_FEEDBACK_EU } from './previewFeedbackLocalesEu'

export type FeatureMaturityId = 'stable' | 'experimental' | 'in-progress' | 'planned'

export interface FeatureMaturityColumn {
  readonly id: FeatureMaturityId
  readonly badge: string
  readonly heading: string
  readonly summary: string
  readonly items: readonly string[]
}

export interface PreviewFeedbackCopy {
  readonly navFeedback: string
  readonly heroPreviewNote: string
  readonly heroFeedbackCta: string
  readonly heroStatusLink: string
  readonly finalCtaFeedbackButton: string
  readonly statusSection: {
    readonly kicker: string
    readonly title: string
    readonly lead: string
    readonly columns: readonly [
      FeatureMaturityColumn,
      FeatureMaturityColumn,
      FeatureMaturityColumn,
      FeatureMaturityColumn,
    ]
    readonly limitationsHeading: string
    readonly limitations: readonly string[]
  }
  readonly feedbackSection: {
    readonly kicker: string
    readonly title: string
    readonly lead: string
    readonly noAccountBadge: string
    readonly categoryLabel: string
    readonly categories: Record<
      FeedbackCategory,
      {
        readonly label: string
        readonly hint: string
      }
    >
    readonly titleLabel: string
    readonly titlePlaceholder: string
    readonly areaLabel: string
    readonly areas: Record<FeedbackArea, string>
    readonly descriptionLabel: string
    readonly descriptionPlaceholder: string
    readonly bugDetailsHeading: string
    readonly bugDetailsToggleShow: string
    readonly bugDetailsToggleHide: string
    readonly reproLabel: string
    readonly reproPlaceholder: string
    readonly expectedLabel: string
    readonly expectedPlaceholder: string
    readonly actualLabel: string
    readonly actualPlaceholder: string
    readonly contactLabel: string
    readonly contactPlaceholder: string
    readonly contactHint: string
    readonly envCheckboxLabel: string
    readonly envPreviewToggle: string
    readonly attachmentsLabel: string
    readonly attachmentsHint: string
    readonly attachmentsDropCta: string
    readonly attachmentsBrowse: string
    readonly attachmentsRemove: string
    readonly attachmentsCompressedTag: string
    readonly attachmentErrors: {
      readonly tooMany: string
      readonly unsupportedType: string
      readonly tooLarge: string
      readonly decodeFailed: string
    }
    readonly privacyHeading: string
    readonly privacyBody: string
    readonly submitLabel: string
    readonly submittingLabel: string
    readonly validationSummary: string
    readonly validationErrors: {
      readonly titleRequired: string
      readonly titleShort: string
      readonly descRequired: string
      readonly descShort: string
    }
    readonly successHeading: string
    readonly successBody: string
    readonly successRefLabel: string
    readonly successCategoryLabel: string
    readonly successAttachmentsLabel: string
    readonly successTimeLabel: string
    readonly submitAnotherLabel: string
    readonly errorHeading: string
    readonly errorPermissionBody: string
    readonly errorOfflineBody: string
    readonly errorQuotaBody: string
    readonly errorGenericBody: string
    readonly retryLabel: string
    readonly downloadFallbackLabel: string
  }
}

const EN_PREVIEW_FEEDBACK: PreviewFeedbackCopy = {
  navFeedback: 'Feedback',
  heroPreviewNote: 'Active build · Expect rough edges · No account needed to test or report issues',
  heroFeedbackCta: 'Share Feedback',
  heroStatusLink: 'View Build Status & Known Limitations ↓',
  finalCtaFeedbackButton: 'Open Feedback Form',
  statusSection: {
    kicker: 'Development Status & Honesty Ledger',
    title: 'What works reliably, what is experimental, and where rough edges remain.',
    lead: 'PXLB Studio is under active public development—it is not a finished drop-in replacement for mature desktop tools yet. Use this breakdown to see what is stable today and what still needs real-world testing.',
    columns: [
      {
        id: 'stable',
        badge: 'STABLE',
        heading: 'Core 2D Workflow',
        summary: 'Tested foundations ready for real sprite, animation, and tilemap evaluation.',
        items: [
          'Indexed8 & RGBA8 pixel canvases with 9 brush tools, layers, groups, clipping masks & 16 blend modes',
          'Layers × Frames animation timeline with onion skinning, linked cels, loop modes & per-frame timing',
          'Tilemap & Tileset workflows, Color Wheel/HSV/RGB, Lospec palette import & 6 customizable UI themes',
          'Local IndexedDB workspace + .px, .pxlb.json, PNG, Sprite Sheet + JSON, GIF, APNG, .aseprite & .psd export/import',
        ],
      },
      {
        id: 'experimental',
        badge: 'EXPERIMENTAL',
        heading: 'Early & Flag-Gated Tools',
        summary: 'Available to test for feedback; behavior and output edge cases are still evolving.',
        items: [
          '6-View Pixel-to-3D workspace & 3D mesh export (experimental preview mode)',
          'Magic procedural & tween animation layers (7 easing curves under active refinement)',
          'WebM / MP4 video export (relying on browser MediaRecorder / VideoEncoder codecs)',
          'Unified square/iso/hex/dot/triangle grids & 1P–3P perspective guide ergonomics',
        ],
      },
      {
        id: 'in-progress',
        badge: 'IN PROGRESS',
        heading: 'Integrations & Mobile UX',
        summary: 'Functional in preview environments while reliability and platform approvals continue.',
        items: [
          'Optional Google Drive (drive.file) sync (tokens currently stay in memory and Google verification is in progress)',
          'pxlb.fun Community single-use session handoff & flattened 1× PNG cover publishing',
          'Mobile bottom-sheet timeline, touch hit targets & stylus ergonomics across compact screens',
        ],
      },
      {
        id: 'planned',
        badge: 'PLANNED',
        heading: 'Upcoming Milestones',
        summary: 'On the roadmap after core stability and preview feedback triage.',
        items: [
          'PXLB Marketplace for curated 2D sprite kits, modular tilesets, palettes & parallax packs',
          'Persistent account-backed cloud sync without manual Drive re-authentication',
          'Real-time collaborative editing & community-prioritized workflow tools',
        ],
      },
    ],
    limitationsHeading: 'Known Limitations in This Preview',
    limitations: [
      'Local browser persistence: Artworks live in your browser IndexedDB by default and can be cleared by OS/browser site-data cleanup unless exported (.px / .pxlb.json).',
      'Google Drive session limits: Access tokens stay strictly in RAM per tab (requiring quick reconnect after page reload), and external accounts may wait on final Google OAuth verification.',
      'Browser & hardware variance: 3D preview acceleration and WebM/MP4 video export depend on WebGL2 and local browser media encoders.',
      'Not a finished desktop replacement: Heavy multi-thousand-frame projects and full plugin ecosystems remain best served by mature native desktop editors for now.',
    ],
  },
  feedbackSection: {
    kicker: 'Preview Feedback · No Account Required',
    title: 'Send honest feedback, bug reports, or workflow notes.',
    lead: 'You do not need an account to report a bug, question a confusing UI control, or suggest what PXLB should fix next. Every submission helps prioritize real improvements.',
    noAccountBadge: 'NO LOGIN REQUIRED · PRIVATE DEVELOPER TRIAGE',
    categoryLabel: 'Feedback Type',
    categories: {
      bug: {
        label: 'Bug Report',
        hint: 'Broken behavior, visual glitches, export mismatches, or crashes',
      },
      feature: {
        label: 'Feature Request',
        hint: 'Missing capabilities you expected in a pixel workflow',
      },
      'ux-ui': {
        label: 'UX / UI Feedback',
        hint: 'Confusing labels, layout crowding, contrast, or touch sizing',
      },
      workflow: {
        label: 'Workflow Feedback',
        hint: 'Multi-step friction in drawing, layers, timeline, or export',
      },
      suggestion: {
        label: 'General Suggestion',
        hint: 'Open-ended thoughts on direction, priorities, or critique',
      },
    },
    titleLabel: 'Summary',
    titlePlaceholder: 'Short summary (e.g., Timeline tag color picker clips on 390px mobile)',
    areaLabel: 'Related Area',
    areas: {
      general: 'General / Landing Preview',
      '2d-canvas': '2D Canvas, Brushes & Layers',
      'timeline-animation': 'Timeline, Frames & Onion Skin',
      'tilemap-tileset': 'Tilemap & Tilesets',
      '3d-volumetric': 'Experimental 3D Modeling',
      'export-interop': 'Export & Import (.px / .psd / .aseprite / GIF / Video)',
      'drive-sync': 'Local Storage & Google Drive Sync',
      community: 'pxlb.fun Community Publishing',
      'mobile-ui': 'Mobile / Tablet Layout & Touch',
    },
    descriptionLabel: 'Details',
    descriptionPlaceholder: 'Describe what happened, what felt off, or what you would change...',
    bugDetailsHeading: 'Optional Repro Details',
    bugDetailsToggleShow: '+ Add steps to reproduce / expected vs. actual',
    bugDetailsToggleHide: '− Hide repro details',
    reproLabel: 'Steps to Reproduce',
    reproPlaceholder: '1. Open ...\n2. Click ...\n3. Observe ...',
    expectedLabel: 'Expected Behavior',
    expectedPlaceholder: 'What you expected to happen',
    actualLabel: 'Actual Behavior',
    actualPlaceholder: 'What actually happened',
    contactLabel: 'Optional Contact (Email or @handle)',
    contactPlaceholder: 'Optional — only if you want follow-up questions',
    contactHint: 'Leave blank to stay completely anonymous.',
    envCheckboxLabel: 'Include basic viewport, locale, active UI theme, and browser summary',
    envPreviewToggle: 'Inspect included environment details',
    attachmentsLabel: 'Optional Screenshots or Diagnostic Logs',
    attachmentsHint: 'Up to 2 files (PNG, JPG, WebP, GIF, .txt, .log, .json). Large images are resized in-browser; max 400 KB encoded per file.',
    attachmentsDropCta: 'Drop images here, paste from clipboard, or choose files',
    attachmentsBrowse: 'Attach Files',
    attachmentsRemove: 'Remove',
    attachmentsCompressedTag: 'Compressed',
    attachmentErrors: {
      tooMany: 'Maximum of 2 attachments per submission reached.',
      unsupportedType: 'Unsupported file type. Use PNG, JPG, WebP, GIF, .txt, .log, or .json.',
      tooLarge: 'File stays above 400 KB after browser compression. Please crop or pick a smaller file.',
      decodeFailed: 'Could not read or decode this file. Try another image or text log.',
    },
    privacyHeading: 'Privacy Notice',
    privacyBody:
      'No account registration or tracking cookies are required. Your message, optional contact handle/email, optional environment snapshot, and attached files are stored privately for PXLB developer review and are never exposed publicly to other visitors.',
    submitLabel: 'Submit Feedback',
    submittingLabel: 'Sending Feedback…',
    validationSummary: 'Please fix the highlighted fields before submitting:',
    validationErrors: {
      titleRequired: 'Please enter a short summary.',
      titleShort: 'Summary must be at least 3 characters.',
      descRequired: 'Please describe your feedback or issue.',
      descShort: 'Please write at least 10 characters so we can act on it.',
    },
    successHeading: 'Feedback received — thank you.',
    successBody:
      'Your report has been recorded in the PXLB preview triage queue. Honest bug reports and critique directly shape what gets fixed next.',
    successRefLabel: 'Reference ID',
    successCategoryLabel: 'Category',
    successAttachmentsLabel: 'Attachments Saved',
    successTimeLabel: 'Submitted',
    submitAnotherLabel: 'Send Another Feedback Note',
    errorHeading: 'Could not reach feedback storage right now.',
    errorPermissionBody:
      'Submission was rejected by Firestore permissions (PXLB project security rules are included in firestore.rules and await project-owner console deployment). Your typed draft below is preserved—you can retry or download a JSON copy.',
    errorOfflineBody:
      'You appear to be offline or Firestore could not be reached. Your typed draft is intact—retry when connected or download a JSON copy.',
    errorQuotaBody:
      'The preview database daily free quota was reached. Please download your report copy below or retry later.',
    errorGenericBody:
      'An unexpected error occurred while saving your feedback. Your draft is preserved below so nothing was lost.',
    retryLabel: 'Retry Submit',
    downloadFallbackLabel: 'Download Report Copy (.json)',
  },
}

const PREVIEW_FEEDBACK_CATALOG: Record<StudioLocale, PreviewFeedbackCopy> = {
  en: EN_PREVIEW_FEEDBACK,
  ...PREVIEW_FEEDBACK_EU,
  ...PREVIEW_FEEDBACK_ASIA,
}

export function getPreviewFeedbackCopy(locale: StudioLocale): PreviewFeedbackCopy {
  return PREVIEW_FEEDBACK_CATALOG[locale] ?? EN_PREVIEW_FEEDBACK
}
