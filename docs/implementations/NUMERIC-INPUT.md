# Numeric input drafts

Constrained numbers keep a text draft while the user is typing. Minimum and maximum limits are applied on Enter, on blur, or on an explicit Create/Apply action. An out-of-range draft is reported on the field (`data-numeric-error` or the status line) and is not written into the document or the engine.

`evaluateNumericDraft` in `apps/studio-web/src/editor/input/numericDraft.ts` is the shared check. `NumericInput` commits a live setting only after the draft is valid. Canvas resize and the new-document form keep the draft until Apply or Create.

The engine still rejects canvas edges outside `8..MAX_CANVAS_SIZE`. The UI blocks those values before `createEditorDocument` or `resizeDocument` is called.

Range sliders are unchanged. Brush size is a slider and a size board, not a typed field. Cel z-index still allows an empty draft, which clears the override on blur.
