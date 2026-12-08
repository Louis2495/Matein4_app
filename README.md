# Matein4 for iPhone

The app loads Matein4.com in a persistent WebKit view. It uses the site's layouts, assets, chess rules, Stockfish, browser storage and deployed integrations directly. In the app, Chess clock sits below Players and the board scanner opens from the camera beside Set up position in the Analysis toolbar. Local website data in Safari and data in the app's WebKit store belong to separate browser profiles.

## Build on a Mac

1. Open `Matein4.xcodeproj` in Xcode 16 or later. The deployment target is iOS 17.4.
2. Select your Apple Developer team and the app's registered bundle identifier in Signing & Capabilities. The checked-in identifier is `com.matein4.ios`.
3. Choose an iPhone simulator or an attached iPhone and run the shared **Matein4** scheme. The camera requires a physical device. Photos import is available when the simulator has an image.
4. For scanner builds, set the user-defined build setting `MATEIN4_SCANNER_URL` on the Matein4 target to your HTTPS `/scan` endpoint. The server setup is below.

Unsigned simulator build from this directory:

```sh
xcodebuild -project Matein4.xcodeproj -scheme Matein4 \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

### Sign-in and links

Email sign-in, backend interactions and OAuth initiation use the website's deployed Supabase project. Google and GitHub OAuth use the system authentication session and the website callback so the site's existing PKCE exchange can finish in the same WebKit store.

For OAuth and password-recovery links on device, serve `/.well-known/apple-app-site-association` on the site's registered callback hosts. Include the signed app's actual `TEAM_ID.bundle.identifier` under `webcredentials.apps` and `applinks.details[].appIDs`. Allow the website's root and password-recovery routes in `applinks.details[].components`. Include the Associated Domains capability in the provisioning profile. Check the existing Supabase redirect allowlist for those same HTTPS website URLs. Test signup, login, provider cancellation and an email recovery link on a signed device before release.

## App-only tools

- **Chess clock** offers presets and separate time, Fischer increment, and delay for each side. On a fresh clock, tap a side to start the other side’s time. Tap the active side to end its turn. Tap the pause icon to pause, then tap the active side to resume. Time uses Apple's monotonic continuous clock, so device sleep and background suspension count while the clock is running. The clock session lives for the lifetime of the app process.
- **Scan a board** opens the camera or Photos picker. Aim from a player's side with the near board edge roughly horizontal and all four corners visible. The scanner sends a resized JPEG without camera metadata to the configured HTTPS server after selection. Review all 64 detected squares, correct pieces, set the side to move and confirm. **Adjust board corners** lets you mark the four corners on the original photo when automatic localization fails. Analysis receives piece placement with no inferred castling or en passant rights and default move counters.
- Touch and hold a board square, then release or drag to another square, to use the website's default annotation behavior.

### Run the scanner service

Build from the `scanner` directory using the supplied CPU container:

```sh
docker build -t matein4-scanner .
docker run --rm -p 127.0.0.1:8766:8000 matein4-scanner
curl -fsS http://127.0.0.1:8766/health
```

Place the container behind the app's HTTPS endpoint. Forward `POST /scan` with `Content-Type: image/jpeg` and `X-Board-Near-Side: white` or `black`. Corner retries send an optional `X-Board-Corners` header containing four normalized x/y pairs in clockwise order, starting at the far-left board corner from the selected side. Requests are capped at 5 MB and 4 megapixels. Photos are processed in memory. Configure request limits at the reverse proxy for the expected traffic and omit request bodies from logs.

The service uses [ChessCog](https://github.com/georg-wolflein/chesscog) and its pretrained board occupancy and piece models. When the general model produces an unusual placement or many uncertain squares, the service compares it with the model fine-tuned on a physical chess set and marks disagreements for review. Model confidence helps identify uncertain squares and can still miss incorrectly recognized pieces. Accuracy varies with the chess set, camera angle, occlusion and lighting.

## App Review

Signed-in users can permanently delete their Matein4 account from **Profile → Account → Delete account**, using the same screen as the website. The live site and Supabase backend must both be deployed before testing a release build.

Use [App Review notes and recording checklist](docs/app-store-review.md) to prepare the Guideline 2.1 reply and App Review Information.

## Verification

Use [the parity checklist](docs/feature-parity.md) for side-by-side device verification. Chromium can exercise the app-only UI and same-site handoff against a local website build, and the clock model can run independently with Swift:

```sh
swiftc Matein4/ChessClock.swift tests/ClockChecks.swift -o /tmp/matein4-clock-checks
/tmp/matein4-clock-checks
```

For the browser bridge check, build the sibling website checkout with `VITE_BASE_PATH=/ npm run build`. Serve its `dist` on port 5175, then run `node tests/workspace.mjs` from this directory. The script uses the website's Playwright dependency and `CHROMIUM_PATH` (default `/usr/bin/chromium`). It exercises the iOS-only JavaScript UI with a mocked native bridge. To also check the iPhone account deletion screen, build the website for that check with `VITE_BASE_PATH=/ VITE_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co VITE_SUPABASE_ANON_KEY=sb_publishable_browser_test_key npm run build`, restart the local preview and run `MATEIN4_TEST_ACCOUNT=1 node tests/workspace.mjs`. The test intercepts all requests to this test project. Use the real release configuration for device QA.

For local scanner validation against a JPEG fixture:

```sh
curl -fsS http://127.0.0.1:8766/scan \
  -H 'Content-Type: image/jpeg' -H 'X-Board-Near-Side: white' \
  --data-binary @board.jpg
```
