# Website parity checklist

Baseline: website main commit `4a428ff97ef3bf4ca112462bfde06943ed655ddf`. The source for each row is the matching page under `src/pages`, shared components under `src/components`, and the Playwright specs under `tests`. Repeat each checked workflow side by side in iPhone Safari and the app with the same website deployment and equivalent accounts and data. Check compact and large iPhones in both orientations. Unchecked rows require verification in the app.

| Done | Area | Workflows to compare |
| --- | --- | --- |
| [ ] | Navigation | Home, Play, Variants, Analysis, Puzzles, Learn, Research, Library, Stats, Players, Community, Sign in, Profile. Controls and Rankings legacy routes, public paths, deep links, back/forward, sidebar, quick search, focus mode, Privacy & source. |
| [ ] | Home | New Game, daily puzzle, rotating meme and its preference, recent games, scrub previews and opening saved games. |
| [ ] | Boards | Tap, drag, legal targets, drop threshold, canceled moves, promotion, premoves, orientation, resize, focus, shortcuts, annotations and colors, material and player labels, board themes and pieces. Verify long press and dragging for annotations. |
| [ ] | Standard Play | Local games, Stockfish opponent/color/rating, online matching and invitations, 3/5/10 minutes and 3+2, countdowns, resignation, draw, takeback, result, notation, persistence and replay. |
| [ ] | Variants | Dropping Squares, Chaos, Random, Blindfold board/text, Crazyhouse, Duck, Atomic, Fog, Three-check, King of the Hill, Horde, Antichess, pawn variants, Chess960, Bughouse and Speedrun. Exercise each mode and opponent that the catalog exposes. |
| [ ] | Multiplayer | Throne queue, Vote Chess, Team Chess, online variants, friend invites, reconnect, spectator and participant views, clocks, shared annotations, room chat and game result. |
| [ ] | Game review | Automatic and resumed analysis, eval graph and jump points, review markers, centipawn loss, performance estimates, move navigation, PGN/image/GIF exports where available. |
| [ ] | Analysis | Stockfish depth/eval, one/two/three lines, line playback, board edit, FEN, branches, save studies, insights, notation controls, import where exposed, clipboard and share/download outputs. |
| [ ] | Research | NovaChess, Chess.com and Lichess sources, lookup progress, persistence across navigation, filters, statistics, weighted move arrows, move selection and export. |
| [ ] | Puzzles | Adaptive catalog, theme selection, daily puzzle, hints, wrong-move feedback, premoves, streak/history, solution/replay, puzzle chat, five-round Guess the Eval with Stockfish. |
| [ ] | Learn | Opening lessons and playable branches, transposition search, workbook exercises, traps and refutations, opening trainer, endgame demos and practice, famous games and exports, history timelines, encyclopedia, trivia and personality quizzes. |
| [ ] | Repertoire | Add/import/edit lines and responses, training, color filters, folders, PGN export, share with friends, incoming shares. |
| [ ] | Library | Studies and branches, practice with either color, saved games and local/online history, filtering, game replay, rename/delete, analysis links and export. |
| [ ] | Stats and Players | Activity and date ranges, records, achievements, training, game strength and Speedrun, country map, rankings and percentiles, players, presence, friends, search and federation records. |
| [ ] | Account | Email signup/login/reset, password recovery return links, enabled OAuth providers, account completion, logout, Profile → Account → Delete account, username, bio, avatar, country, FIDE/USCF IDs and privacy. |
| [ ] | Controls and appearance | All board behaviors, keyboard bindings, annotation colors, audio, piano, uploaded images/sounds, typography, layouts, presets and settings import/export where exposed. Relaunch and confirm persistence. |
| [ ] | Chat and moderation | On iPhone, report and block in Players and report a shared repertoire in Learn. Verify blocked players cannot send new requests or invitations. Website chat is available in Safari. Check the moderation queue and chat Realtime delivery on the website. |
| [ ] | Platform and backend | Website styling and all responsive states, safe areas, text entry, clipboard, file inputs, export share sheet, external URLs and pop-ups; real Supabase authentication, Realtime and edge functions; network-loss and offline behavior. |
| [ ] | iOS clock | Asymmetric times, zero/increment/delay and combined controls, start, running-side press, switch, pause/resume, reset, flag fall, screen lock and suspension. |
| [ ] | iOS board photo | Use camera and Photos with real non-starting positions, different sets and lighting. Verify orientation, 64-square recognition, uncertainty, correction, FEN and handoff to existing Analysis. |

## Cloud verification

- The Swift clock checks passed for asymmetric time, delay consumed across pause/resume, increment, reset and flag fall after a simulated suspension interval.
- Mobile Chromium loaded the repository's production website build with the app script and a mocked native bridge. Home rendered, the clock opened and docked beside Analysis, a touch hold marked a real board square, and a corrected scan loaded into the site's Analysis route.
- The recognition service matched all 64 squares on ChessCog's rendered non-starting position 3828 and on both reference photos of the fine-tuned physical set. A manually marked corner retry matched the white-side reference photograph. Difficult third-party photos still produced misses and incorrect positions.
- The scanner container built and served health and recognition requests as its non-root service user.
- Native app compilation and signing, iPhone WebKit visuals, live account workflows, camera permissions, actual screen lock and the full website parity checklist require a Mac with Xcode and an iPhone.
