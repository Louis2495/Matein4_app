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
  await page.goto("https://matein4.com/");
  await page.getByRole("heading", {name: "Welcome to Matein4", exact: true}).waitFor();
  await page.getByRole("button", {name: "Open navigation"}).click();
  await page.getByRole("button", {name: "Chess clock", exact: true}).click();
  await page.getByRole("dialog", {name: "Chess clock"}).waitFor();
  await page.evaluate(() => window.Matein4Native.receive("clock", {times: [60000, 90000], side: 0, running: false, flagged: null}));
  await page.getByRole("button", {name: "Start", exact: true}).click();
  assert.equal(await page.evaluate(() => window.bridgeMessages.at(-1).action), "clockStart");
  await page.evaluate(() => window.Matein4Native.receive("clock", {times: [59400, 90000], side: 0, running: true, flagged: null}));
  await page.getByRole("button", {name: "White · 1:00", exact: true}).click();
  assert.equal(await page.evaluate(() => window.bridgeMessages.at(-1).side), 0);
  await page.getByRole("button", {name: "Use beside Analysis"}).click();
  await page.locator("#matein4-clock-dock").waitFor();

  await page.getByRole("button", {name: "Open navigation"}).click();
  await page.getByRole("button", {name: "Scan a board", exact: true}).click();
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
  const marked = page.getByRole("button", {name: "e4, empty", exact: true});
  await marked.scrollIntoViewIfNeeded();
  const bounds = await marked.boundingBox();
  assert.ok(bounds);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2}]});
  await new Promise(resolve => setTimeout(resolve, 650));
  await cdp.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  await marked.evaluate(button => {
    if (!button.hasAttribute("data-annotation")) throw new Error("The long press did not mark the square.");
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
  assert.equal(await page.locator(".site-background").evaluate(node => getComputedStyle(node).backgroundColor), "rgb(8, 15, 26)");

  async function swipe(from, to) {
    const header = await page.locator(".topbar").boundingBox();
    const y = header.y + header.height / 2;
    await cdp.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x: from, y}]});
    await cdp.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: [{x: to, y}]});
    await cdp.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  }
  await tab("play");
  await swipe(315, 100);
  await page.waitForURL("**/#variants");
  const gallery = page.locator(".variant-gallery:visible").first();
  await gallery.waitFor();
  assert.equal(await gallery.evaluate(node => getComputedStyle(node).gridTemplateColumns.split(" ").length), 2);
  const art = await gallery.locator(":is(.variant-picture,.multiplayer-picture,.speedrun-picture)").first().boundingBox();
  assert.ok(art.width >= 110);
  await tab("research");
  await swipe(100, 315);
  await page.waitForURL("**/#learn");
  await page.getByText("Motifs, events, and more", {exact: true}).waitFor();
  await page.getByText("Replay legendary games", {exact: true}).waitFor();
  await tab("puzzles");
  await page.locator(".puzzle-layout").waitFor();
  const sidebar = page.locator(".puzzle-sidebar");
  assert.equal(await sidebar.evaluate(node => getComputedStyle(node).overflowY), "visible");
  assert.equal(await page.locator(".puzzle-layout .board-resize-handle").first().isVisible(), false);
  assert.deepEqual(errors, []);
  console.log("Mobile layout, swipe navigation, clock, and scanner checks passed");
} finally {
  await browser.close();
}
