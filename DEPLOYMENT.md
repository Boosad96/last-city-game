# Deployment

## Local preview

Install Node.js 22 or newer and open this project folder. Run:

```sh
npm ci
npm test
npm run build
npm run dev
```

Open your local port 3000. To run the browser suite, install Chromium and run `npm run test:browser`. On operating systems where Chromium is elsewhere, set `CHROMIUM_PATH` to its executable.

## Private Reddit playtest

1. In Reddit, prepare a small private test subreddit that you moderate. Use your own Reddit account.
2. Run `npx devvit login` and complete the browser sign-in. Check the account with `npx devvit whoami`.
3. Run `npx devvit playtest YOUR_TEST_SUBREDDIT` using the subreddit name without the `r/` prefix.
4. Open the test subreddit on Reddit and use the subreddit menu's **Publish LAST CITY** action. Open the generated interactive post and choose **Play Daily Crisis**.
5. Verify logged-in and logged-out behavior, native sharing, simultaneous ranked submissions, the moderator panel, and cron callbacks. Test a Reddit Android app and iOS app alongside desktop. Use **Run maintenance** for the non-posting recovery operation. Test scheduled post creation only in the private test community and disable it again afterward if desired.

The owner should confirm the app slug is available or set the final slug in `devvit.json` and `package.json` before the first upload. Devvit hosts the published client and server directly.

## Review and installation

With the qualified account and final slug, run `npx devvit upload` for an owner-only version when needed. The currently installed CLI exposes `npx devvit publish` to build, upload source, and request review. Run it only after the owner has approved submission. After approval, the catalog listing provides the graphical installation flow for eligible moderators. Use the publishing checklist for required catalog fields and moderator communication.
