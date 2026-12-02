# Test report · December 2, 2026

## Passed

- `npm run build` produced the Devvit Web HTML, CSS and ES modules plus the CommonJS server. The SDK's own schema parser accepted `devvit.json`.
- `npm test` passed 13 tests covering 30 distinct launch missions, exhaustive validation across 365 rotations, UTC boundaries, energy, cascading dependencies, deterministic scoring, server-side validation, concurrent idempotency, rank ordering, achievements and streaks, scheduler rollups, challenge validation, recovery, and cohort deduplication.
- `npm run test:devvit` passed two integration tests using Reddit's `@devvit/test` harness and the SDK Redis client. It verified ranked-write retries, profile and leaderboard persistence, completion counting, and request caps.
- `npm run test:browser` passed in headless Chromium at 1440, 768, 390, and 320 CSS pixels. It exercised touch selection and restoration, plan submission, result and leaderboard rendering, spoiler-safe copy, challenge creation and share-link playback, community featuring controls, practice play, and the built no-scroll splash. Nine screenshots are in `assets/screenshots/`. The opening, mobile, launch, and promotional art were inspected visually.
- The production dependency audit reported zero vulnerabilities at the time of the run. Expanded client JavaScript was about 40 KB minified, the splash script about 22 KB, and shared CSS about 14 KB, before transport compression.

## Pending owner playtest

The Devvit CLI reported no signed-in Reddit account. The private Reddit device checks therefore remain open. These cover app installation and launch on actual Reddit clients, native share-sheet behavior, scheduler publishing and retries, production Redis concurrency under load, and performance on ordinary Android phones. Browser emulation and the SDK harness do not provide that evidence. There is no public deployment or review outcome.
