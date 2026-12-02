# Architecture

| Component | Responsibility |
| --- | --- |
| `src/shared/missions.mjs` | Catalog, UTC rotation, deterministic seeds, custom challenge codecs |
| `src/shared/simulation.mjs` | Directed service capacity, merit, exhaustive solver |
| `src/client/map.mjs` | Procedural isometric SVG, map hit targets, weather and network effects |
| `src/client/main.mjs` | Input, previews, dialogs, native share bridge, synthesized audio |
| `src/server/service.mjs` | Ranked results, validation, leaderboards, progression, voting, rotation and analytics |
| `src/server/storage.mjs` | Installation Redis and an in-memory test/preview adapter |
| `src/server/http.mjs` | Bounded HTTP inputs, request limits and moderator routes |
| `src/server/devvit.mjs` | Reddit identity, post data, moderation permissions and publishing |
| `scripts/build.mjs` | esbuild packaging for both Web entry points and the Devvit server |

The request date determines the current UTC puzzle. A delayed scheduler cannot extend a leaderboard's submission window. The ranked write watches the result, profile, and maintenance keys and commits result, progression, leaderboard membership and completion count in one Redis transaction. Redis expiration handles cleanup. The server holds a small cache of validated definitions and the persistent state stores mission or result identifiers. Custom share codes are deterministic and reconstructible, so no permanent per-code record is required.

Each installation owns its leaderboard and analytics. The built client contains the same deterministic solver used by the server, which makes ranked play verifiable but also makes automated optimal-plan search possible. See SECURITY.md.

The local preview swaps the SDK bridge for clipboard sharing and uses the in-memory storage adapter. The production build emits two ES modules and styles for the client, and a CommonJS server.
