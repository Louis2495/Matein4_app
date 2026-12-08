import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

const website = new URL("../../matein4_website/package.json", import.meta.url);
const require = createRequire(website);
const {chromium} = require("@playwright/test");
const script = await readFile(new URL("../Matein4/Workspace.js", import.meta.url), "utf8");
const baseURL = process.env.MATEIN4_TEST_WEBSITE ?? "http://127.0.0.1:5175";
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium"});
try {
  const page = await browser.newPage({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  const errors = [];
  if (process.env.MATEIN4_TEST_ACCOUNT === "1") {
    await page.route("https://abcdefghijklmnopqrst.supabase.co/**", route => {
      const pathname = new URL(route.request().url()).pathname;
      return route.fulfill({json: pathname.endsWith("/auth/v1/settings") ? {external: {email: true}} : []});
    });
  }
  page.setDefaultTimeout(9000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("https://matein4.com/**", async route => {
    const url = new URL(route.request().url());
    const response = await route.fetch({url: new URL(url.pathname + url.search, baseURL).href});
    await route.fulfill({response});
  });
  await page.addInitScript(() => {
    window.bridgeMessages = [];
    Object.defineProperty(window, "webkit", {value: {
      messageHandlers: {matein4: {postMessage: message => window.bridgeMessages.push(message)}}
    }});
  });
  await page.addInitScript({content: script});
  await page.route("**/data/puzzles.json", route => route.fulfill({json: [{
    id: "replay-test", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e2e4", "e7e5", "g1f3", "b8c6"], sourceRating: 1500, themes: ["opening"]
  }]}));
  await page.goto("https://matein4.com/");
  await page.getByRole("heading", {name: "Welcome to Matein4", exact: true}).waitFor();
  assert.equal(await page.locator(".daily-meme").count(), 0);
  const headerLogin = page.locator(".topbar").getByRole("button", {name: "Log in", exact: true});
  await headerLogin.waitFor();
  assert.equal(await headerLogin.evaluate(node => getComputedStyle(node).borderTopColor), "rgb(255, 88, 111)");
  const loginBounds = await headerLogin.boundingBox();
  assert.ok(loginBounds.x > 280);
  await headerLogin.click();
  await page.waitForURL("**/#signin");
  await page.evaluate(() => { location.hash = "home"; });
  await page.getByRole("heading", {name: "Welcome to Matein4", exact: true}).waitFor();
  await page.getByRole("button", {name: "Open navigation"}).click();
  const clockLink = page.locator('[data-nav="players"] + [data-ios-tool="clock"]');
  assert.equal(await clockLink.locator("svg").evaluate(node => getComputedStyle(node).backgroundColor), "rgb(40, 161, 80)");
  await clockLink.click();
  const clock = page.getByRole("dialog", {name: "Chess clock"});
  await clock.waitFor();
  await page.evaluate(() => window.Matein4Native.receive("clock", {
    times: [60000, 90000], side: 0, running: false, hasStarted: false, flagged: null
  }));
  const whiteClock = clock.locator('[data-clock-side="0"]');
  const blackClock = clock.locator('[data-clock-side="1"]');
  assert.equal(await whiteClock.textContent(), "1:00");
  assert.equal(await blackClock.textContent(), "1:30");
  assert.equal(await clock.getByRole("button", {name: "Start", exact: true}).count(), 0);
  await whiteClock.click();
  assert.deepEqual(await page.evaluate(() => window.bridgeMessages.at(-1)), {action: "clockPress", side: 0});
  await page.evaluate(() => window.Matein4Native.receive("clock", {
    times: [60000, 89400], side: 1, running: true, hasStarted: true, flagged: null
  }));
  assert.equal(await blackClock.evaluate(node => getComputedStyle(node).borderTop), "14px solid rgb(27, 195, 71)");
  assert.equal(await whiteClock.evaluate(node => getComputedStyle(node).color), "rgb(96, 96, 96)");
  assert.ok(await whiteClock.evaluate(node => parseFloat(getComputedStyle(node).fontSize) > 80));
  const whitePaddle = await whiteClock.boundingBox(), blackPaddle = await blackClock.boundingBox();
  assert.ok(whitePaddle.y < blackPaddle.y && whitePaddle.height > 370 && blackPaddle.height > 370);
  assert.equal(await clock.locator(".matein4-clock-toolbar").evaluate(node => getComputedStyle(node).backgroundColor), "rgb(183, 31, 57)");
  const menu = clock.getByRole("button", {name: "Open navigation"});
  assert.equal(await menu.evaluate(node => getComputedStyle(node).backgroundColor), "rgb(183, 31, 57)");
  assert.ok((await menu.boundingBox()).x < 20);
  assert.equal(await clock.getByRole("button", {name: "Close", exact: true}).count(), 0);

  await clock.getByRole("button", {name: "Reset", exact: true}).click();
  await clock.getByRole("button", {name: "Cancel", exact: true}).click();
  assert.equal(await page.evaluate(() => window.bridgeMessages.at(-1).action), "clockPress");
  await clock.getByRole("button", {name: "Reset", exact: true}).click();
  await clock.getByRole("button", {name: "Confirm reset", exact: true}).click();
  assert.equal(await page.evaluate(() => window.bridgeMessages.at(-1).action), "clockReset");
  const pause = clock.getByRole("button", {name: "Pause", exact: true});
  await pause.tap();
  assert.equal(await page.evaluate(() => window.bridgeMessages.at(-1).action), "clockPause");
  await page.evaluate(() => window.Matein4Native.receive("clock", {
    times: [60000, 89400], side: 1, running: false, hasStarted: true, flagged: null
  }));
  await pause.waitFor({state: "hidden"});
  await blackClock.tap();
  assert.deepEqual(await page.evaluate(() => window.bridgeMessages.at(-1)), {action: "clockPress", side: 1});
  await clock.getByRole("button", {name: "Time controls", exact: true}).click();
  await clock.getByRole("button", {name: "3+2", exact: true}).click();
  assert.deepEqual(await page.evaluate(() => window.bridgeMessages.at(-1)), {
    action: "clockReset", seconds: [180, 180], increment: [2, 2], delay: [0, 0]
  });
  await clock.getByRole("button", {name: "Time controls", exact: true}).click();
  await clock.getByRole("button", {name: "Custom", exact: true}).click();
  const whiteSettings = clock.getByRole("group", {name: "White", exact: true});
  const blackSettings = clock.getByRole("group", {name: "Black", exact: true});
  await whiteSettings.getByLabel("Minutes", {exact: true}).fill("2");
  await whiteSettings.getByLabel("Seconds", {exact: true}).fill("30");
  await whiteSettings.getByLabel("Increment (sec)").fill("4");
  await blackSettings.getByLabel("Delay (sec)").fill("7");
  await clock.getByRole("button", {name: "Start", exact: true}).click();
  assert.deepEqual(await page.evaluate(() => window.bridgeMessages.at(-1)), {
    action: "clockReset", seconds: [150, 180], increment: [4, 2], delay: [0, 7]
  });
  for (const side of [0, 1]) {
    const expired = side === 0 ? whiteClock : blackClock;
    const opponent = side === 0 ? blackClock : whiteClock;
    await page.evaluate(side => window.Matein4Native.receive("clock", {
      times: side === 0 ? [0, 89400] : [60000, 0], side, running: false, hasStarted: true, flagged: side
    }), side);
    const flag = expired.locator(".matein4-clock-flag");
    await flag.waitFor();
    const flagBounds = await flag.boundingBox();
    const timeBounds = await expired.locator(".matein4-clock-time").boundingBox();
    assert.ok(flagBounds.y >= timeBounds.y + timeBounds.height);
    assert.equal(await opponent.locator(".matein4-clock-flag").isVisible(), false);
    assert.match(await expired.getAttribute("aria-label"), /out of time/);
  }
  await page.evaluate(() => window.Matein4Native.receive("clock", {
    times: [60000, 90000], side: 0, running: false, hasStarted: false, flagged: null
  }));
  assert.equal(await clock.locator(".matein4-clock-flag:visible").count(), 0);
  await menu.click();
  await page.locator('#site-sidebar [data-nav="analysis"]').click();
  await page.waitForURL("**/#analysis");

  assert.equal(await page.locator("#site-sidebar").getByRole("button", {name: "Scan a board", includeHidden: true}).count(), 0);
  const toolbar = page.getByRole("group", {name: "Analysis actions"});
  const camera = toolbar.locator('button[aria-label="Edit position"] + .matein4-scan-trigger');
  await camera.waitFor();
  assert.ok(await toolbar.evaluate(node => {
    const bar = node.getBoundingClientRect();
    const buttons = [...node.querySelectorAll("button")].map(button => button.getBoundingClientRect());
    return Math.abs((buttons[0].left + buttons.at(-1).right) / 2 - (bar.left + bar.right) / 2) < 2
      && buttons.every((button, index) => button.width >= 44 && button.top === buttons[0].top
        && (!index || button.left - buttons[index - 1].right >= 4));
  }));
  await camera.click();
  const dialog = page.getByRole("dialog", {name: "Scan a board"});
  await dialog.getByLabel("Side closest to the camera").selectOption("black");
  await dialog.getByRole("button", {name: "Choose photo"}).click();
  assert.deepEqual(await page.evaluate(() => window.bridgeMessages.at(-1)),
    {action: "photo", camera: false, side: "black"});
  await page.evaluate(() => {
    const squares = Array(64).fill("");
    squares[7] = "k";
    squares[52] = "p";
    squares[62] = "K";
    window.Matein4Native.receive("scan", {squares, uncertain: [52]});
  });
  assert.equal(await dialog.getByRole("group", {name: "Review scanned squares"}).getByRole("button").count(), 64);
  await dialog.getByRole("button", {name: "e2, Black pawn, uncertain", exact: true}).click();
  await dialog.getByLabel("Piece on e2").selectOption("P");
  await dialog.getByLabel("Side to move").selectOption("b");
  assert.equal(await dialog.locator("output").textContent(), "7k/8/8/8/8/8/4P3/6K1 b - - 0 1");
  await dialog.getByRole("button", {name: "Load in Analysis"}).click();
  await page.getByRole("button", {name: "e2, white pawn", exact: true}).waitFor();
  assert.match(decodeURIComponent(new URL(page.url()).hash), /fen:7k\/8\/8\/8\/8\/8\/4P3\/6K1 b - - 0 1$/);
  const analysisBar = await page.locator(".analysis-layout .analysis-navigation").boundingBox();
  const analysisMeter = await page.locator(".analysis-layout .eval-meter").boundingBox();
  const analysisBoard = await page.locator(".analysis-layout .board").boundingBox();
  assert.ok(Math.abs(analysisBar.x - analysisMeter.x) < 2);
  assert.ok(Math.abs(analysisBar.x + analysisBar.width - analysisBoard.x - analysisBoard.width) < 2);
  const marked = page.getByRole("button", {name: "e4, empty", exact: true});
  await marked.scrollIntoViewIfNeeded();
  const bounds = await marked.boundingBox();
  assert.ok(bounds);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2}]});
  await new Promise(resolve => setTimeout(resolve, 650));
  await cdp.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  await marked.evaluate(button => {
    if (button.hasAttribute("data-annotation")) throw new Error("The long press added a mobile annotation.");
  });
  assert.equal(await page.locator(".board-resize-handle").first().isVisible(), false);
  const tab = async name => {
    await page.evaluate(name => { location.hash = name; }, name);
    await page.locator(`[data-nav="${name}"][aria-current="page"]`).waitFor({state: "attached"});
  };
  await tab("home");
  assert.equal(await page.locator(".home-app").isVisible(), false);
  const free = await page.locator(".home-free").boundingBox();
  const group = await page.locator(".home-app-group").boundingBox();
  assert.equal(free.width, group.width);
  assert.ok(await page.locator(".home-free-copy").evaluate(node => {
    const [free, ads] = node.querySelectorAll("strong");
    return free.getBoundingClientRect().top === ads.getBoundingClientRect().top &&
      getComputedStyle(free, "::after").content.includes("·");
  }));
  const welcome = await page.locator(".home-welcome").boundingBox(), daily = await page.locator(".home-puzzle").boundingBox();
  const originalGap = await page.locator(".home-dashboard").evaluate(node =>
    Math.min(22, Math.max(10, innerHeight * .02)) + 96 / 2.54 + 48 + parseFloat(getComputedStyle(node).rowGap));
  assert.ok(Math.abs(daily.y - welcome.y - welcome.height - originalGap / 2) < 2);
  assert.equal(await page.locator(".site-background").evaluate(node => getComputedStyle(node).backgroundColor), "rgb(8, 15, 26)");

  async function swipe(from, to) {
    const header = await page.locator(".topbar").boundingBox();
    const y = header.y + header.height / 2;
    await cdp.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x: from, y}]});
    await cdp.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: [{x: to, y}]});
    await cdp.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  }
  await tab("play");
  const friendPlay = page.getByRole("button", {name: "Play a Friend", exact: true});
  await friendPlay.waitFor();
  const friendCentered = () => {
    const bounds = document.querySelector(".invite-friends-option")?.getBoundingClientRect();
    return bounds && Math.abs(bounds.top + bounds.height / 2 - innerHeight / 2) < 2;
  };
  await page.waitForFunction(friendCentered);
  await swipe(315, 100);
  await page.waitForURL("**/#variants");
  const gallery = page.locator(".variant-gallery:visible").first();
  await gallery.waitFor();
  assert.equal(await gallery.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length), 2);
  const art = await gallery.locator(":is(.variant-picture,.multiplayer-picture,.speedrun-picture)").first().boundingBox();
  assert.ok(art.width >= 110);
  await gallery.getByRole("button", {name: "Team Chess", exact: true}).click();
  await page.waitForFunction(friendCentered);
  const toggle = await page.locator(".variants-hub .play-opponent-toggle").first().boundingBox();
  assert.ok(Math.abs(toggle.x + toggle.width / 2 - 195) < 2);
  await page.getByRole("button", {name: "Computer", exact: true}).click();
  const options = page.getByRole("button", {name: "Game options", exact: true});
  assert.ok(await options.evaluate(node => {
    const text = document.createRange();
    text.selectNode(node.firstChild);
    const rect = text.getBoundingClientRect(), box = node.getBoundingClientRect();
    return Math.abs(rect.left + rect.width / 2 - box.left - box.width / 2) < 2;
  }));
  await tab("research");
  const researchNav = await page.locator(".research-layout .board-navigation").boundingBox();
  const meter = await page.locator(".research-layout .eval-meter").boundingBox();
  assert.equal(researchNav.x, meter.x);
  const researchBoard = await page.locator(".research-layout .board").boundingBox();
  assert.ok(Math.abs(researchNav.x + researchNav.width - researchBoard.x - researchBoard.width) < 2);
  await swipe(100, 315);
  await page.waitForURL("**/#learn");
  await page.getByText("Motifs, events, and more", {exact: true}).waitFor();
  await page.getByText("Replay legendary games", {exact: true}).waitFor();
  await tab("puzzles");
  await page.locator(".puzzle-layout").waitFor();
  const switcher = page.getByRole("group", {name: "Puzzle modes"});
  await switcher.waitFor();
  assert.equal(await switcher.getByRole("button", {name: "Puzzles", exact: true}).getAttribute("aria-pressed"), "true");
  await switcher.getByRole("button", {name: "Guess the eval", exact: true}).click();
  await switcher.locator('button[aria-pressed="true"]').getByText("Guess the eval", {exact: true}).waitFor();
  await switcher.getByRole("button", {name: "Daily Puzzle", exact: true}).click();
  await switcher.locator('button[aria-pressed="true"]').getByText("Daily Puzzle", {exact: true}).waitFor();
  await page.locator(".puzzle-chat").waitFor({state: "attached"});
  assert.equal(await page.locator(".puzzle-chat").isVisible(), false);
  await switcher.getByRole("button", {name: "Puzzles", exact: true}).click();
  await page.locator(".puzzle-practice-card").waitFor();
  const sidebar = page.locator(".puzzle-sidebar");
  assert.equal(await sidebar.getByRole("heading", {name: "Replay", exact: true}).count(), 0);
  const replaySlider = sidebar.getByRole("slider", {name: "Puzzle replay position"});
  await replaySlider.waitFor();
  const first = sidebar.getByRole("button", {name: "First puzzle position"});
  const last = sidebar.getByRole("button", {name: "Last puzzle position"});
  assert.equal(await first.isDisabled(), true);
  assert.equal(await last.isDisabled(), true);
  assert.equal(await sidebar.evaluate(node => getComputedStyle(node).overflowY), "visible");
  assert.equal(await page.locator(".puzzle-layout .board-resize-handle").first().isVisible(), false);
  const puzzleFits = () => {
    const rating = document.querySelector(".puzzle-rating-card").getBoundingClientRect();
    const replay = document.querySelector(".puzzle-replay-card").getBoundingClientRect();
    const practice = document.querySelector(".puzzle-practice-card").getBoundingClientRect();
    return rating.bottom < replay.top && replay.bottom <= innerHeight && practice.top >= innerHeight;
  };
  await page.waitForFunction(puzzleFits);
  await page.setViewportSize({width: 375, height: 667});
  await page.waitForFunction(puzzleFits);
  await page.setViewportSize({width: 390, height: 844});
  await page.waitForFunction(puzzleFits);
  const practice = page.getByRole("heading", {name: "Practice", exact: true});
  await practice.scrollIntoViewIfNeeded();
  assert.ok(await practice.evaluate(node => node.getBoundingClientRect().bottom <= innerHeight));

  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole("button", {name: "Open navigation"}).click();
  assert.equal(await page.locator("#sidebar-chat").isVisible(), false);
  const scrim = page.getByRole("button", {name: "Close navigation"});
  await scrim.click({position: {x: 380, y: 80}});
  await scrim.waitFor({state: "hidden"});

  const puzzleSquare = (name, piece) => page.locator(".puzzle-board").getByRole("button", {
    name: new RegExp("^" + name + ", " + (piece || ""))
  });
  await puzzleSquare("e7", "black pawn").click();
  await puzzleSquare("e5", "empty").click();
  await puzzleSquare("f3", "white knight").waitFor();
  await first.click();
  await puzzleSquare("e7", "black pawn").waitFor();
  assert.equal(await replaySlider.inputValue(), "0");
  assert.equal(await first.isDisabled(), true);
  await last.click();
  await puzzleSquare("f3", "white knight").waitFor();
  assert.equal(await replaySlider.inputValue(), "2");
  assert.equal(await last.isDisabled(), true);
  await page.evaluate(() => { location.hash = "profile/controls"; });
  await page.waitForURL("**/#profile");
  await page.getByRole("button", {name: "Controls", exact: true}).waitFor({state: "hidden"});

  await page.route("**/engine/stockfish-19-lite-single.js", route => route.fulfill({
    contentType: "application/javascript",
    body: `self.onmessage=({data})=>{if(data==='uci')postMessage('uciok');else if(data==='isready')postMessage('readyok');};`,
  }));
  await tab("play");
  await page.getByRole("button", {name: "Computer", exact: true}).click();
  await page.getByRole("button", {name: "Start game", exact: true}).click();
  const square = name => page.locator(`.play-match .board-square[aria-label^="${name},"]`);
  for (const name of ["e2", "e4", "g1", "f3", "f3", "g5"]) await square(name).tap();
  const queue = page.locator(".premove-queue");
  await queue.getByText("f3g5", {exact: false}).waitFor();
  await square("h5").tap();
  assert.match(await queue.textContent(), /g1f3/);
  assert.doesNotMatch(await queue.textContent(), /f3g5/);
  await square("h5").tap();
  await queue.waitFor({state: "hidden"});
  if (process.env.MATEIN4_TEST_ACCOUNT === "1") {
    const user = {
      id: "11111111-1111-4111-8111-111111111111",
      email: "review@example.test",
      app_metadata: {provider: "email"},
      user_metadata: {},
    };
    const key = "sb-abcdefghijklmnopqrst-auth-token";
    let requested = false;
    await page.route("https://abcdefghijklmnopqrst.supabase.co/**", async route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname.endsWith("/functions/v1/chess")) {
        assert.deepEqual(route.request().postDataJSON(), {action: "delete_account", confirm: true});
        requested = true;
        await route.fulfill({json: {deleted: true}});
      } else if (pathname.endsWith("/auth/v1/logout")) {
        await route.fulfill({status: 204});
      } else if (pathname.endsWith("/auth/v1/settings")) {
        await route.fulfill({json: {external: {email: true}}});
      } else if (pathname.endsWith("/rest/v1/profiles")) {
        await route.fulfill({json: {id: user.id, screen_name: "Review Player", country: "", avatar: "", bio: ""}});
      } else {
        await route.fulfill({json: []});
      }
    });
    await page.evaluate(({key, user}) => {
      const expires_at = Math.floor(Date.now() / 1000) + 3600;
      const access_token = `e30.${btoa(JSON.stringify({sub: user.id, exp: expires_at}))}.test`;
      localStorage.setItem(key, JSON.stringify({user, expires_at, access_token, refresh_token: "test"}));
    }, {key, user});
    await page.goto("https://matein4.com/#profile");
    // Reload the document so the WebView starts with the injected session.
    await page.reload();
    await page.getByRole("button", {name: "Delete account", exact: true}).tap();
    const deletion = page.getByRole("dialog", {name: "Delete your Matein4 account?"});
    await deletion.getByRole("button", {name: "Permanently delete account", exact: true}).tap();
    await deletion.waitFor({state: "hidden"});
    await page.waitForFunction(key => localStorage.getItem(key) === null, key);
    assert.equal(requested, true);
    console.log("Mobile account deletion against mocked Supabase passed");
  }
  assert.deepEqual(errors, []);
  console.log("Mobile layout, swipe navigation, clock, and scanner checks passed");
} finally {
  await browser.close();
}
