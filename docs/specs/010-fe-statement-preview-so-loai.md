---
area: fe
depends_on: [009]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/agents/fe.md]
---

# Spec 010: "Số loại" in the two statement confirm previews

## Goal
Spec 009 renamed "Số dòng" to "Số loại" on `/sales`. This spec finishes the job: the two statement confirm dialogs still show "Số dòng" with the raw line count. Both become "Số loại", showing the number of distinct seafood in the preview, the same meaning as on `/sales`.

This spec describes the code as it is on main after 009 is merged.

## Acceptance criteria
- [ ] `frontend/src/pages/dead-seafood/index.tsx` (supplier "Xác nhận chốt bảng kê" dialog, line ~273): the label `Số dòng:` becomes `Số loại:`, and the value `statementPreview.lines.length` becomes `new Set(statementPreview.lines.map((l) => l.seafoodName)).size`.
- [ ] `frontend/src/pages/statements/index.tsx` (customer confirm dialog, line ~647): the label `Số dòng:` becomes `Số loại:`, and the value `preview.lines.length` becomes `new Set(preview.lines.map((l) => l.seafoodName)).size`.
- [ ] `grep -rn "Số dòng" frontend/src` returns nothing.
- [ ] Nothing else in those dialogs changes: "Tổng tiền", "Kỳ đối soát", markup and classes all stay.

## Decisions (Opus's call, override if wrong)
- **Count by `seafoodName`.** `DraftStatementLine` (from `StatementItem`) has no `seafoodId`, and adding one would touch `lib/calc.ts` and mock types for a label. Names are unique per seafood in the catalog.
- **Inline expression, no helper, no unit test.** It is a one-expression display change in two places. 009 made the same call for `/sales`, and the Playwright flows check it.
- **No glossary or contract change.** UI label only.

## Scope
- May edit:
  - `frontend/src/pages/dead-seafood/index.tsx` (only the "Số loại" line)
  - `frontend/src/pages/statements/index.tsx` (only the "Số loại" line)
- Must not touch:
  - `frontend/src/lib/**`, `frontend/src/mock/**`, `frontend/src/components/**`
  - other pages, `StatementPreview.tsx`, existing tests, `package.json`
  - `backend/`, `docs/`

## Tests (written test-first by the area worker)
No new test file: the change is two inline display expressions, with no logic to unit test. No `test(010)` red commit is needed. Existing tests must still pass.
- Runner setup: none.

## Contract changes
- none (FE only, mock data)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text.
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`.
- Never: edit existing tests, change `buildStatementLines` or the line types, change any other text in the dialogs, write `docs/memory` or `docs/specs`, commit secrets, push or merge.

## Open questions
- None blocking. Default taken: the count is by seafood name, because preview lines carry no seafood id.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli` at 1440x900, after resetting the demo data. Screenshots go to `artifacts/screenshots/010/<flow>-1440.png`.
1. **Customer preview.** Open `http://127.0.0.1:5901/statements`. Pick a customer and a period that has at least one sale with the same seafood from two suppliers (create one on `/sales` if the seed has none). Open the confirm dialog. It reads "Số loại: N", and N is lower than the number of rows in the preview table.
2. **Supplier preview.** Open `http://127.0.0.1:5901/dead-seafood`. Pick a supplier and a date range that has two lines of the same seafood (create a second sale if needed), then open "Chốt bảng kê". The dialog reads "Số loại: N", with N equal to the distinct seafood count.
3. **No leftovers.** `grep -rn "Số dòng" frontend/src` prints nothing (paste the output).

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths
- Open issues / assumptions

## Failure semantics
Non-zero test exit, a build failure, or an edited existing test = Task failed (not a deliverable).
