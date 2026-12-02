# LAST CITY

**One City. Limited Resources. Every Decision Matters.**

LAST CITY is a daily disaster-recovery strategy game for Reddit. Survey an isometric city, spend a fixed energy reserve, and preview how each restoration raises or lowers capacity elsewhere on the Butterfly Grid. Submit one ranked recovery plan per UTC day, or experiment in Practice, Archive, and Community Challenges.

## Play

1. Select a numbered building on the map or a service below it.
2. Read its cost, linked services, and projected impact.
3. Restore services within the energy reserve. You can revise your plan before committing.
4. Compare your score with the installation leaderboard. Share your result or a challenge without revealing your moves.

## Run locally

Use Node.js 22 or newer. Run `npm ci`, then `npm run dev` and open port 3000. The local preview uses one demo account and memory-only storage. `npm test` runs the deterministic and service tests. Run `npm run build` before `npm run test:browser`, which needs Chromium or `CHROMIUM_PATH` and records screenshots.

The Reddit build uses Devvit Web 0.15.6 and Reddit hosting, Redis, identity, Scheduler, and native sharing. See [deployment](DEPLOYMENT.md), [publishing](REDDIT_PUBLISHING.md), and [verification status](TEST_REPORT.md).

## Permissions and support

The app uses Redis for installation records and the Reddit moderator scope for permission checks and posts made by the app account after a moderator action or explicit opt-in. The app requests no outbound fetch domains. Payments, media uploads, and as-user posting are disabled. Contact the moderators of the community where LAST CITY is installed for help. The owner should add a monitored support channel before public review. See the [privacy notice](PRIVACY.md).
