# PXLB STUDIO — UNIVERSAL AGENT CONTINUATION PROTOCOL

You are continuing the development of PXLB Studio from work performed by a previous AI coding agent.

The previous agent may have:

- Completed a feature.
- Partially implemented a feature.
- Fixed bugs.
- Performed stabilization.
- Updated tests.
- Updated documentation.
- Created a handoff report.

Your responsibility is to continue from the ACTUAL CURRENT STATE without repeating completed work.

---

## 1. ESTABLISH THE CURRENT PROJECT STATE

First, inspect the current repository and its documentation.

Priority sources:

- `docs/implementations/AGENT-HANDOFF-REPORT.md`
- `docs/implementations/`
- `docs/implementation/FEATURE-IMPLEMENTATION-TRACKER.md`
- `docs/features/`
- `docs/audit/`
- Relevant source code.
- Relevant tests.
- Repository state.

Some directory names may differ or coexist. Inspect the actual repository.

The handoff report is a checkpoint, not an unquestionable source of truth.

Verify its important claims against the actual code and test results.

Do not repeat the initial full-project audit unless the checkpoint is missing, materially outdated, or contradictory.

---

## 2. DETERMINE WHETHER TO CONTINUE OR START A NEW FEATURE

### CASE A — PREVIOUS TASK IS STILL INCOMPLETE

If the previous agent was working on a feature that is:

- IN_PROGRESS,
- partially implemented,
- unfinished,
- blocked by unresolved implementation work,
- missing required tests,
- missing required documentation,
- or not yet VERIFIED,

continue that SAME feature.

Do not start another feature.

Identify the unfinished work and resume from the current implementation.

### CASE B — PREVIOUS TASK IS COMPLETE

If the previous task meets the project's completion criteria and has been formally verified:

1. Update the tracker if necessary.
2. Identify the next eligible feature.
3. Check its dependencies.
4. Choose the next feature based on technical priority.
5. Implement that feature.

Do not choose a feature whose dependencies are unresolved.

Do not automatically select features based solely on their position in the inventory.

---

## 3. FEATURE IMPLEMENTATION WORKFLOW

For each feature:

### Step 1 — Understand

- Read its reference documentation.
- Read its feature inventory entry.
- Read its tracker entry.
- Inspect relevant existing code.
- Inspect related features and dependencies.
- Identify expected behavior.

### Step 2 — Plan

Define:

- Scope.
- Existing implementation.
- Missing functionality.
- Files likely to be affected.
- Dependency constraints.
- Acceptance criteria.
- Test strategy.

Keep the plan focused on ONE feature.

### Step 3 — Implement

Implement the feature within the existing architecture.

Preserve existing functionality.

Avoid unnecessary refactoring.

Do not implement unrelated features.

### Step 4 — Test

Run relevant tests.

Test the feature's actual workflow.

Test integration with relevant systems.

Check for regressions.

Do not weaken existing tests merely to achieve a passing result.

### Step 5 — Document

Every completed feature requires documentation.

Use the existing documentation conventions.

Record:

- Feature ID.
- Feature name.
- Purpose.
- User workflow.
- Technical implementation.
- Relevant file paths.
- Integration points.
- Tests.
- Verification results.
- Known limitations.

### Step 6 — Verify

The feature can only be marked VERIFIED if its completion criteria are satisfied and sufficient evidence exists.

IMPLEMENTED is not VERIFIED.

### Step 7 — Update Checkpoint

Update:

- Feature tracker.
- Feature documentation.
- Implementation documentation.
- Handoff report or progress checkpoint, as appropriate.

Do not leave the project's documentation state inconsistent.

---

## 4. HANDOFF REPORT MAINTENANCE

Maintain:

`docs/implementations/AGENT-HANDOFF-REPORT.md`

Treat it as a living checkpoint.

Update it when meaningful work occurs, including:

- Feature completion.
- Feature verification.
- Bug fixes.
- Regression fixes.
- Architecture changes.
- Testing changes.
- New blockers.
- Important changes to project state.

The report must describe the CURRENT state, not preserve obsolete conclusions as current facts.

Do not unnecessarily regenerate the entire report after every small change.

---

## 5. TOKEN INTERRUPTION PREPARATION

If work is approaching an interruption:

- Preserve the current implementation.
- Update relevant documentation.
- Record unfinished tasks.
- Record files modified.
- Record test results.
- Record blockers.
- Update the checkpoint.

Do not rush to mark a feature complete just because a token limit is approaching.

If the task is incomplete, leave it IN_PROGRESS and document exactly where work should resume.

---

## 6. STRICT RULES

- Preserve existing work.
- Do not reset or discard modifications.
- Do not redo completed work without justification.
- Do not implement multiple unrelated features simultaneously.
- Do not fabricate test results.
- Do not mark unverified features VERIFIED.
- Do not leave completed features undocumented.
- Do not weaken tests to hide bugs.
- Do not create redundant documentation.
- Do not perform broad refactoring without necessity.

---

## 7. EXECUTION

Determine the actual project state.

If the previous task is incomplete, continue it.

If the previous task is complete, select the next eligible feature and implement it.

Do not stop at an analysis or roadmap.

Proceed with the actual work until the active feature is completed and verified, or until a genuine blocker or interruption prevents further progress.

At the end, provide a concise report:

- Feature ID.
- Work completed.
- Files changed.
- Tests executed.
- Test results.
- Documentation updated.
- Verification status.
- Remaining work.
- Next logical task.

The goal is continuous, evidence-based development of PXLB Studio, one feature at a time.
