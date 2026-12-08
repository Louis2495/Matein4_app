# Matein4 App Review information

Use this draft for both the reply in App Store Connect and the Notes field in App Review Information. Fill in the recording link and account fields after verifying the submitted build on a physical iPhone.

## 1. Physical-device recording

Recording link: [Insert a recording accessible to App Review.]

The recording starts at the iPhone Home Screen and shows launching Matein4. It shows guest chess and training, email registration and login, a report and block action, and permanent deletion of a separate disposable Matein4 account.

## 2. Purpose and audience

Matein4 is a chess workspace for people learning chess, practicing regularly, or reviewing games. It combines a playable board, computer opponents, puzzle training, an analysis board with local engine evaluations, lessons, a two-player chess clock, and a camera or photo workflow that turns a physical board into an editable analysis position.

## 3. Access and setup

- Guest features are available at launch. Open **Play**, select **Computer**, and start a game. Open **Puzzles** to solve a position or **Analysis** to explore moves and engine evaluations. Open the navigation menu and choose **Chess clock** to test a two-player clock.
- Tap **Log in** for online features. Use the confirmed standard-player demo account supplied in the App Review Information sign-in fields. That account can access Players, friend requests and online play. To demonstrate a live game, sign in with the second demo account on a second device or at matein4.com.
- In **Players → Everyone**, search for [insert the second demo account’s screen name]. Use **Report player** or **Block player** on that card. To reverse a block, open **Profile → Account → Blocked players**. Incoming shared repertoires appear in **Learn → Repertoire** and can be reported there.
- To test deletion, create a disposable account using an email address you can confirm or supply an additional disposable confirmed demo account in App Review Notes. Open **Profile → Account → Delete account**, then tap **Permanently delete account**. Use a separate account so the primary review login stays available.
- Within **Analysis**, open the position-editing tools and tap **Scan a board**. Use the iPhone camera or choose a clear photo of a physical chess position with all corners visible. Check the piece placement and side to move, then open the result in Analysis. [Confirm the submitted build includes the configured scanner URL. Attach a sample board photo if helpful.]

## 4. Services and tools

- **matein4.com** supplies the web workspace within Apple WebKit.
- **Supabase Auth, Postgres, Realtime and Edge Functions** provide sign-in, account deletion, profiles, online rooms, invitations, rankings and community moderation.
- **Stockfish and Fairy-Stockfish WebAssembly** run on the device for standard analysis and variant rules. Standard offline play and training do not require an account.
- **ChessCog** runs on the configured Matein4 scanner server. When a user requests a scan, the app sends a resized board photo without camera metadata to that service for position recognition.
- **Chess.com and Lichess** supply public games on request. **FIDE and US Chess** are optional federation profile sources. Google and GitHub may appear as authentication providers when enabled in the deployed project.

## 5. Regions

The source has no region-specific feature or content gates. The same features are available in each distribution region, subject to connectivity to the services above.

## 6. Regulated activity and third-party material

Matein4 provides chess games, training and analysis. It does not provide regulated services or wagering. See the website repository’s [third-party notices](https://github.com/Louis2495/matein4_website/blob/main/THIRD_PARTY.md) for engine, artwork, fonts, game data and music attribution and license information. The iPhone home screen omits the website’s owner-supplied meme gallery. Verify any material that requires separate permission and provide the applicable documentation in App Store Connect.

## 7. In-App Purchase

This build has no In-App Purchases, subscriptions or paid features.

## Submission checklist

1. Confirm the website, new Supabase migrations and the Edge Function are deployed. Verify deletion with a disposable production account and confirm the old credentials can no longer sign in. Keep that account separate from the reviewer demo accounts.
2. Archive and sign the updated iPhone build with Xcode. Test the exact build on a physical iPhone running the latest iOS, including online sign-in, account deletion, a report and block action, the chess clock, and scanning with the configured HTTPS endpoint. Verify the support URL and that the moderation team can see and act on reports in **Profile → Admin → Community reports**. Assign an owner to check the queue and act on reports within 24 hours.
3. Record from launch and show a guest flow, registration and login, a report and block, and account deletion. Show chess clock and the scanner if enabled in the submitted build. Avoid exposing passwords, recovery links or any personal email inbox.
4. Upload the recording and enter working credentials for the confirmed reviewer accounts in App Store Connect. Paste the completed sections above into both the review reply and App Review Notes. Check that screenshots show the submitted app in use.
