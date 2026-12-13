# Conventions
Owner: Opus. Workers read only.

## Shared
- Layout: `backend/` (BE area), `frontend/` (FE area). A spec's `May edit` stays inside its area.
- Local servers bind to `127.0.0.1` (never just `localhost`, which can resolve to `::1` and hit another app). Ports: BE `3901`, FE `5901`; tests use an ephemeral port. Check a port first with `lsof -nP -iTCP:<port> -sTCP:LISTEN`.
- Test-first: worker commits `test(NNN): ...` (red), then `feat(NNN): ...` (green). Tests are read-only after the red commit.
- Smallest diff that meets the spec; no new dependency without `orca orchestration ask`.

## BE
- TBD once the stack is chosen (test runner, lint, folder layout).

## FE
- Stack: React 19 + TypeScript + Vite (`root: frontend`), Tailwind CSS 4, shadcn/ui, Lucide, React Router. `package.json`, `vite.config.ts`, `tsconfig.json` live at the repo root.
- UI text in Vietnamese. Money, quantity and date formats: see `docs/product-brief.md` section 5.
- Playwright screenshots → `artifacts/screenshots/<spec-id>/`.
