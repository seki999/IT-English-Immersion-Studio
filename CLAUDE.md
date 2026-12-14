# CLAUDE.md

Read **AGENTS.md** first: the same rules apply to Claude Code.

Additional notes for Claude Code sessions:
- Windows dev machine. Use `npx tsx scripts/<name>.ts` for scripts. Playwright reuses an existing `vite preview` on port 4173, so rebuild (`npm run build`) before running e2e tests after code changes, or the tests will run against a stale `dist/`.
- When you add a view, add its route in `src/router/index.ts` (with `meta.en`, `meta.zh` and `icon`) and add it to the route list in `tests/e2e/navigation.spec.ts`.
- When you change the Zod schema, update `schemas/` (`npm run schemas:generate`) and re-run `npm run content:check`.
- Test-only speech: append `?silent=1` to the URL to use the timer speech provider.
- Report test results honestly in `docs/TEST_REPORT.md`, including what was not run.
