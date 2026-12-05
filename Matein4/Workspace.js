(() => {
  if (!["matein4.com", "www.matein4.com"].includes(location.hostname) || location.protocol !== "https:") return;
  const send = (action, fields = {}) => webkit.messageHandlers.matein4.postMessage({action, ...fields});
  const make = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const button = (text, click, className = "btn secondary") => {
    const element = make("button", text, className);
    element.type = "button";
    element.addEventListener("click", click);
    return element;
  };
  const label = (text, input) => {
    const element = make("label", text);
    element.append(input);
    return element;
  };
  const select = (options) => {
    const element = make("select");
    for (const [value, text] of options) element.add(new Option(text, value));
    return element;
  };
  const number = (value, min, max) => {
    const element = make("input");
    Object.assign(element, {type: "number", inputMode: "decimal", value, min, max, step: "any", required: true});
    return element;
  };
  function toolIcon(markup) {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [key, value] of Object.entries({viewBox: "0 0 24 24", width: 19, height: 19,
      fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round",
      "stroke-linejoin": "round", "aria-hidden": "true"})) icon.setAttribute(key, value);
    icon.innerHTML = markup;
    return icon;
  }
  const clockSettings = {white: 300, black: 300, increment: 0, delay: 0, first: "white"};
  let modal;
  let clockInAnalysis = false;
  let clockState;
  let scanState;
  let refreshClock;
  let refreshScan;
  let headerTouch;
  let puzzleSidebar;
  const puzzleSize = new ResizeObserver(placePuzzleReplay);

  function placePuzzleReplay() {
    const replay = puzzleSidebar?.querySelector(".puzzle-replay-card");
    if (!replay) return;
    const previous = parseFloat(puzzleSidebar.style.paddingTop) || 0;
    const bottom = replay.getBoundingClientRect().bottom + scrollY - previous;
    const padding = innerHeight - bottom - 20;
    puzzleSidebar.style.paddingTop = Math.max(0, Math.floor(padding)) + "px";
  }

  addEventListener("resize", placePuzzleReplay);

  addEventListener("touchstart", event => {
    headerTouch = undefined;
    if (event.touches.length !== 1 || !event.target.closest(".workspace-shell > .topbar")) return;
    const {identifier, clientX, clientY} = event.touches[0];
    headerTouch = {identifier, clientX, clientY};
  }, {passive: true});

  addEventListener("touchcancel", () => { headerTouch = undefined; }, {passive: true});
  addEventListener("touchend", event => {
    if (!headerTouch) return;
    const start = headerTouch;
    headerTouch = undefined;
    const end = Array.from(event.changedTouches).find(touch => touch.identifier === start.identifier);
    if (!end) return;
    const distance = end.clientX - start.clientX;
    if (Math.abs(distance) < 48 || Math.abs(distance) < 1.5 * Math.abs(end.clientY - start.clientY)) return;
    event.preventDefault();
    const pages = Array.from(document.querySelectorAll("#site-sidebar [data-nav]"));
    const current = pages.findIndex(page => page.getAttribute("aria-current") === "page");
    if (current !== -1) pages[current + (distance < 0 ? 1 : -1)]?.click();
  }, {passive: false});

  function install() {
    const sidebar = document.querySelector("#site-sidebar nav");
    if (!sidebar) return;
    const library = sidebar.querySelector('[data-nav="library"]');
    if (library && !sidebar.querySelector('[data-ios-tool="clock"]')) {
      const item = button("", () => {
        document.querySelector(".sidebar-scrim")?.click();
        openClock();
      }, "");
      item.dataset.iosTool = "clock";
      item.append(toolIcon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'), make("span", "Chess clock"));
      library.after(item);
    }
    const engineLabel = document.querySelector(".analysis-summary-row > .analysis-engine-label");
    if (engineLabel && !engineLabel.parentElement.querySelector(".matein4-scan-trigger")) {
      const camera = button("", openScanner, "icon-btn matein4-scan-trigger");
      camera.setAttribute("aria-label", "Scan a board");
      camera.title = "Scan a board";
      camera.append(toolIcon('<path d="M14 4h-4L8 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>'));
      engineLabel.after(camera);
    }
    for (const tile of document.querySelectorAll(".learn-landing .learn-tile")) {
      const description = tile.querySelector("p");
      const title = tile.querySelector("h2")?.textContent;
      const copy = title === "Encyclopedia" ? "Motifs, events, and more"
        : title === "Famous Games" ? "Replay legendary games" : undefined;
      if (copy && description && description.textContent !== copy) description.textContent = copy;
    }
    const controls = Array.from(document.querySelectorAll(".profile-segments > button"))
      .find(button => button.textContent.trim() === "Controls");
    if (controls) {
      controls.hidden = true;
      if (controls.classList.contains("active")) controls.parentElement.firstElementChild.click();
    }
    const chat = document.querySelector(".global-chat-panel");
    if (chat) document.querySelector(".sidebar-scrim")?.click();
    const siteLogin = document.querySelector(".sidebar-sign-in");
    for (const host of [document.querySelector(".topbar-right"), chat?.querySelector(".chat-dock-heading")]) {
      if (!host) continue;
      const existing = host.querySelector(".matein4-login");
      if (!siteLogin) {
        existing?.remove();
      } else if (!existing) {
        const login = button("Log in", event => {
          event.stopPropagation();
          chat?.querySelector('[aria-label="Close global chat"]')?.click();
          siteLogin.click();
        }, "btn secondary matein4-login");
        if (chat?.contains(host)) {
          for (const type of ["pointerdown", "pointermove", "pointerup"]) {
            login.addEventListener(type, event => event.stopPropagation());
          }
          host.lastElementChild.before(login);
        } else {
          host.append(login);
        }
      }
    }
    const playLogin = document.querySelector(".quick-online-play > .sign-in-action");
    if (playLogin && playLogin.textContent.trim() !== "Log in to play online") {
      playLogin.textContent = "Log in to play online";
    }

    const practice = document.querySelector(".puzzle-practice-card");
    const nextSidebar = practice?.parentElement;
    if (nextSidebar !== puzzleSidebar) {
      puzzleSize.disconnect();
      puzzleSidebar = nextSidebar;
      if (puzzleSidebar) {
        puzzleSize.observe(puzzleSidebar.previousElementSibling);
        puzzleSize.observe(puzzleSidebar.querySelector(".puzzle-replay-card"));
      }
    }
    placePuzzleReplay();

    const workspace = document.getElementById("workspace");
    const analysis = /^#analysis(?:\/|$)/.test(location.hash) || (!location.hash && location.pathname === "/analysis/");
    const dock = document.getElementById("matein4-clock-dock");
    if (clockInAnalysis && analysis && workspace && !dock) {
      const row = make("div", "", "matein4-clock-row");
      row.id = "matein4-clock-dock";
      row.append(...clockButtons(), button("Clock controls", openClock));
      workspace.prepend(row);
      drawClock();
    } else if (dock && (!analysis || !clockInAnalysis)) dock.remove();
  }

  function dialog(title, onClose) {
    modal?.close();
    const existing = document.querySelector(".app");
    if (!existing) return;
    const view = make("dialog", "", "matein4-native-dialog");
    const heading = make("h2", title);
    heading.id = "matein4-native-title";
    view.setAttribute("aria-labelledby", heading.id);
    const header = make("div", "", "matein4-native-header");
    header.append(heading, button("Close", () => view.close()));
    view.append(header);
    view.addEventListener("close", () => {
      view.remove();
      if (modal === view) modal = undefined;
      onClose?.();
    }, {once: true});
    existing.append(view);
    modal = view;
    view.showModal();
    return view;
  }

  function clockButtons() {
    return ["White", "Black"].map((side, index) => {
      const key = button(side, () => send("clockPress", {side: index}), "btn secondary matein4-clock-side");
      key.dataset.clockSide = index;
      return key;
    });
  }

  function drawClock() {
    if (!clockState) return;
    for (const key of document.querySelectorAll("[data-clock-side]")) {
      const side = Number(key.dataset.clockSide);
      const milliseconds = clockState.times[side];
      const seconds = Math.ceil(milliseconds / 1000);
      const whole = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
      const tenth = Math.ceil(milliseconds / 100);
      const display = seconds <= 10 ? `0:${String(Math.floor(tenth / 10)).padStart(2, "0")}.${tenth % 10}` : whole;
      const text = `${side === 0 ? "White" : "Black"} · ${display}`;
      if (key.textContent !== text) key.textContent = text;
      key.disabled = !clockState.running || clockState.side !== side;
      key.classList.toggle("secondary", clockState.side !== side || !clockState.running);
    }
    refreshClock?.();
  }

  function openClock() {
    const view = dialog("Chess clock", () => {
      refreshClock = undefined;
      if (!clockInAnalysis) send("clockClose");
    });
    if (!view) return;
    view.classList.add("matein4-clock-screen");
    view.addEventListener("cancel", event => {
      if (clockState?.running) event.preventDefault();
    });
    const row = make("div", "", "matein4-clock-paddles");
    const [white, black] = clockButtons();
    const pause = button("Hold to pause", event => {
      if (event.detail === 0) send("clockPause");
    }, "btn secondary matein4-clock-pause");
    let hold;
    pause.addEventListener("pointerdown", () => {
      clearTimeout(hold);
      hold = setTimeout(() => send("clockPause"), 650);
    });
    for (const event of ["pointerup", "pointerleave", "pointercancel"]) {
      pause.addEventListener(event, () => clearTimeout(hold));
    }
    row.append(black, pause, white);
    const status = make("p");
    status.setAttribute("role", "status");
    const settings = make("div", "", "matein4-native-fields");
    const inputs = {
      white: number(clockSettings.white, 0.1, 86400),
      black: number(clockSettings.black, 0.1, 86400),
      increment: number(clockSettings.increment, 0, 3600),
      delay: number(clockSettings.delay, 0, 3600),
      first: select([["white", "White"], ["black", "Black"]]),
    };
    inputs.first.value = clockSettings.first;
    for (const [key, text] of Object.entries({white: "White time (seconds)", black: "Black time (seconds)",
      increment: "Increment (seconds)", delay: "Delay (seconds)", first: "First to move"})) {
      settings.append(label(text, inputs[key]));
    }
    function reset() {
      for (const input of Object.values(inputs)) if (!input.reportValidity()) return false;
      for (const [key, input] of Object.entries(inputs)) {
        clockSettings[key] = input.type === "number" ? input.valueAsNumber : input.value;
      }
      send("clockReset", clockSettings);
      return true;
    }
    let edited = false;
    settings.addEventListener("input", () => { edited = true; });
    const start = button("Start", () => {
      if (edited && !reset()) return;
      edited = false;
      send("clockStart");
    }, "btn");
    const commands = make("div", "", "button-row");
    commands.append(start, button("Reset", () => { if (reset()) edited = false; }));
    commands.append(button(clockInAnalysis ? "Hide analysis clock" : "Use beside Analysis", () => {
      clockInAnalysis = !clockInAnalysis;
      if (clockInAnalysis && !/^#analysis(?:\/|$)/.test(location.hash)) location.hash = "analysis";
      view.close();
      install();
    }));
    const options = make("details");
    options.append(make("summary", "Time controls"), settings);
    view.append(row, status, commands, options);
    refreshClock = () => {
      const state = clockState;
      const side = state.side === 0 ? "White" : "Black";
      const message = state.flagged !== null ? `${state.flagged === 0 ? "White" : "Black"} ran out of time.`
        : state.running ? `${side} to move` : `Paused · ${side} to move`;
      if (status.textContent !== message) status.textContent = message;
      view.classList.toggle("clock-running", state.running);
      start.disabled = state.flagged !== null;
      for (const input of Object.values(inputs)) input.disabled = state.running;
    };
    drawClock();
    send("clockOpen");
  }

  function placement(squares) {
    const ranks = [];
    for (let i = 0; i < 64; i += 8) {
      ranks.push(squares.slice(i, i + 8).map(piece => piece || ".").join("").replace(/\.+/g, empty => empty.length));
    }
    return ranks.join("/");
  }

  function openScanner() {
    const view = dialog("Scan a board", () => { refreshScan = undefined; });
    if (!view) return;
    const near = select([["white", "White"], ["black", "Black"]]);
    const turn = select([["w", "White"], ["b", "Black"]]);
    const status = make("p", "", "muted");
    status.setAttribute("role", "status");
    const output = make("div");
    const controls = make("div", "", "button-row");
    const capture = (camera) => {
      scanState = {waiting: true};
      redraw();
      send("photo", {camera, side: near.value});
    };
    const adjust = button("Adjust board corners", () => send("adjustCorners"));
    adjust.hidden = true;
    const camera = button("Take photo", () => capture(true), "btn");
    const photos = button("Choose photo", () => capture(false));
    controls.append(camera, photos, adjust);
    view.append(make("p", "Include all four board corners and take the photo from a player’s side. The selected photo is sent to Matein4’s recognition service."),
      label("Side closest to the camera", near), controls, status, output);

    function redraw() {
      const state = scanState;
      camera.disabled = photos.disabled = near.disabled = !!state?.waiting;
      adjust.hidden = !state?.canAdjust;
      output.replaceChildren();
      status.textContent = state?.waiting ? "Recognizing the position…" : state?.error || "";
      if (!state?.squares) return;

      const squares = state.squares;
      const board = make("div", "", "matein4-scan-board");
      board.setAttribute("aria-label", "Review scanned squares");
      board.setAttribute("role", "group");
      let appearance = {};
      try { appearance = JSON.parse(localStorage.getItem("novachess-appearance-v2")) || {}; } catch {}
      for (const [key, fallback] of [["light", "#e8e3d1"], ["dark", "#7b997f"]]) {
        const color = appearance[key];
        board.style.setProperty(`--${key}-square`, CSS.supports("color", color) ? color : fallback);
      }
      const correction = make("div", "", "matein4-native-fields");
      const fen = make("output", "", "matein4-scan-fen");
      const hint = make("p", "", "muted");
      const validPiece = /^[prnbqk]$/i;
      const style = ["Merida", "Sculpted", "Fantasy", "Chessnut", "Celtic"].includes(appearance.pieceStyle)
        ? appearance.pieceStyle.toLowerCase() + "/" : "";
      const pieceBase = new URL("/pieces/" + style, location.origin).href;
      function squareName(index) { return "abcdefgh"[index % 8] + (8 - Math.floor(index / 8)); }
      function pieceName(piece) {
        if (!piece) return "empty";
        return (piece === piece.toUpperCase() ? "White " : "Black ") +
          ({p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king"})[piece.toLowerCase()];
      }
      const pieces = ["", ..."PNBRQKpnbrqk"].map(piece => [piece, pieceName(piece)]);
      let selected = -1;
      const renderSquare = (key, index) => {
        key.replaceChildren();
        const piece = squares[index];
        if (validPiece.test(piece)) {
          const img = make("img");
          img.src = pieceBase + (piece === piece.toUpperCase() ? "w" : "b") + piece.toUpperCase() + ".svg";
          img.alt = "";
          key.append(img);
        }
        const uncertain = state.uncertain.has(index);
        if (uncertain) key.append(make("span", "?", "matein4-uncertain"));
        key.setAttribute("aria-label", `${squareName(index)}, ${pieceName(piece)}${uncertain ? ", uncertain" : ""}`);
        key.setAttribute("aria-pressed", String(selected === index));
      };
      const keys = squares.map((_, index) => {
        const key = button("", () => {
          selected = index;
          const choice = select(pieces);
          choice.value = squares[index];
          choice.addEventListener("change", () => {
            squares[index] = choice.value;
            state.uncertain.delete(index);
            renderSquare(key, index);
            updateFen();
          });
          correction.replaceChildren(label(`Piece on ${squareName(index)}`, choice),
            button("Confirm square", () => {
              state.uncertain.delete(index);
              renderSquare(key, index);
              updateFen();
            }));
          keys.forEach(renderSquare);
        }, (Math.floor(index / 8) + index % 8) % 2 ? "dark" : "light");
        board.append(key);
        renderSquare(key, index);
        return key;
      });
      const load = button("Load in Analysis", () => {
        const hash = "analysis/" + encodeURIComponent("fen:" + fen.value);
        location.hash = hash;
        send("discardPhoto");
        scanState = undefined;
        view.close();
      }, "btn");
      function updateFen() {
        const whiteKings = squares.filter(piece => piece === "K").length;
        const blackKings = squares.filter(piece => piece === "k").length;
        const pawnOnEdge = [...squares.slice(0, 8), ...squares.slice(56)].some(piece => /p/i.test(piece));
        load.disabled = whiteKings !== 1 || blackKings !== 1 || pawnOnEdge;
        fen.value = placement(squares) + " " + turn.value + " - - 0 1";
        hint.textContent = load.disabled ? "Use one king per side and move any pawns off the first and eighth ranks."
          : state.uncertain.size ? `${state.uncertain.size} uncertain squares. Review all pieces and tap any square to correct it.`
            : "Review the position and choose the side to move.";
      }
      turn.onchange = updateFen;
      updateFen();
      output.append(board, hint, correction, label("Side to move", turn), fen,
        make("p", "The photo does not establish castling rights, en passant, or the move counters. Analysis starts with those rights unset.", "muted"),
        load);
    }
    refreshScan = redraw;
    redraw();
  }

  window.Matein4Native = {
    receive(type, payload) {
      if (type === "clock") {
        clockState = payload;
        drawClock();
      }
      if (type === "scan") {
        if (Array.isArray(payload.squares) && payload.squares.length === 64 &&
            payload.squares.every(piece => typeof piece === "string" && /^[prnbqk]?$/i.test(piece)) &&
            Array.isArray(payload.uncertain)) {
          scanState = {squares: payload.squares, canAdjust: payload.canAdjust === true, uncertain: new Set(payload.uncertain.filter(i => Number.isInteger(i) && i >= 0 && i < 64))};
        } else {
          scanState = payload.cancelled ? undefined : payload.waiting ? {waiting: true}
            : {error: payload.error || "The scanner returned an incomplete position.", canAdjust: payload.canAdjust === true};
        }
        refreshScan?.();
      }
    }
  };

  for (const type of ["pointerdown", "contextmenu"]) {
    addEventListener(type, event => {
      if (event.button === 2 && event.target.closest(".board")) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  }

  addEventListener("DOMContentLoaded", () => {
    document.documentElement.setAttribute("data-matein4-ios", "");
    const viewport = document.querySelector('meta[name="viewport"]');
    if (viewport && !viewport.content.includes("viewport-fit")) viewport.content += ", viewport-fit=cover";
    const style = make("style");
    style.textContent = `
      .matein4-native-dialog { box-sizing:border-box; width:min(calc(100% - 24px),520px); max-height:calc(100dvh - 28px);
        margin:auto; overflow:auto; background:var(--panel-solid); color:var(--text); border:1px solid var(--accent-soft);
        border-radius:var(--radius); padding:16px; font:inherit; }
      body { background:#080f1a; }
      .app.bg-default { --base:#080f1a !important; }
      .app.bg-default .site-background { background:var(--base); }
      .workspace-shell > .topbar { touch-action:pan-y; }
      .home-app-group > .home-app, .app .board-resize-handle { display:none; }
      .home-app-group > .home-free { grid-column:1 / -1; }
      .app .workspace { padding-bottom:max(18px,env(safe-area-inset-bottom)); }
      .workspace:has(.puzzle-layout) .puzzle-layout:has(.puzzle-sidebar) {
        height:auto;
      }
      .workspace:has(.puzzle-layout) .puzzle-layout > .puzzle-sidebar {
        max-height:none;
        overflow:visible;
      }
      .app .variant-gallery,
      .app .variants-hub.setup-active :is(.variant-gallery,.computer-variant-gallery) {
        width:100%; grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:auto;
        max-height:none; flex:none; margin-block:0; gap:12px;
      }
      .app .workspace-shell:has(.variants-hub.setup-active),
      .app .workspace:has(.variants-hub.setup-active) > div:first-child,
      .app .workspace:has(.variants-hub.setup-active) > div:first-child > div,
      .app .workspace .variants-hub.setup-active { height:auto; }
      .app .workspace .variants-hub.setup-active { container-type:normal; }
      .app .variants-hub.setup-active .variant-settings-footer { order:-1; }
      .app .variants-hub.setup-active .variant-gallery button {
        container-type:normal; min-height:138px; padding:8px; font-size:.85rem;
      }
      .app .variant-gallery :is(.variant-picture,.multiplayer-picture,.speedrun-picture),
      .app .variants-hub.setup-active .variant-gallery :is(.variant-picture,.multiplayer-picture,.speedrun-picture) {
        width:min(100%,140px); height:auto;
      }
      .app .puzzle-layout > .puzzle-sidebar > .puzzle-rating-card { order:-2; min-height:64px; }
      .puzzle-sidebar > .puzzle-replay-card { order:-1; }
      .puzzle-sidebar > .puzzle-practice-card { margin-top:12px !important; }
      @media(max-width:760px) and (orientation:portrait) {
        .app .puzzle-layout:has(.puzzle-practice-card) .board-frame {
          max-width:max(180px,calc(100dvh - 440px)) !important;
        }
      }
      .app .research-layout .board-navigation { margin-inline-start:0; }
      .app .variants-hub > .play-hub-heading {
        position:static; align-self:center; justify-content:center; width:100%;
      }
      .app .variants-hub .play-opponent-toggle { margin-inline:0; }
      .app .variant-settings-footer .options-toggle { position:relative; justify-content:center; padding-inline:28px; }
      .app .variant-settings-footer .options-toggle > svg {
        position:absolute; inset-inline-end:8px;
      }
      .app .quick-online-play:has(> .sign-in-action) {
        background:none; border:0; box-shadow:none;
      }
      .app:has(.topbar-right > .matein4-login) .sidebar-sign-in { display:none; }
      .app .topbar-right { margin-inline-start:auto; }
      .app .chat-dock-heading > .matein4-login { margin-inline-start:auto; }
      .profile-segments > button[hidden] { display:none; }
      .app:has(> .global-chat-panel) > :is(.workspace-shell,.sidebar,.sidebar-scrim,.skip-link) { visibility:hidden; }
      .app > .global-chat-panel {
        inset:0 !important; width:100% !important; height:100dvh !important;
        box-sizing:border-box; border:0; border-radius:0; box-shadow:none; background:var(--base);
        padding-bottom:max(18px,env(safe-area-inset-bottom));
      }
      .global-chat-panel :is(.chat-edge,.chat-resize-handle) { display:none; }
      .global-chat-panel .chat-dock-heading { cursor:default; }
      .sidebar nav [data-ios-tool="clock"] { --nav-color:#28a150; }
      .analysis-summary-row:has(> .matein4-scan-trigger) { grid-template-columns:auto minmax(0,1fr) auto auto; }
      .analysis-summary-row > .matein4-scan-trigger { width:44px; height:44px; padding:0; }
      @media(max-width:600px) {
        .analysis-summary-row:has(> .matein4-scan-trigger) { grid-template-columns:auto minmax(0,1fr) auto; }
      }
      .board-square { -webkit-touch-callout:none; }
      .matein4-native-dialog::backdrop { background:#0009; }
      .matein4-native-header { display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .matein4-native-header h2 { margin:0; }
      .matein4-native-fields, .matein4-clock-row { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:8px 0; }
      .matein4-native-dialog label { display:grid; gap:4px; margin:8px 0; }
      .matein4-native-dialog input, .matein4-native-dialog select { min-width:0; }
      .matein4-native-dialog.matein4-clock-screen[open] {
        inset:0; width:100%; max-width:none; height:100dvh; max-height:none;
        border:0; border-radius:0; display:flex; flex-direction:column; gap:8px;
        padding-bottom:max(12px,env(safe-area-inset-bottom));
      }
      .matein4-clock-screen > p { margin:0; }
      .matein4-clock-paddles {
        flex:1; min-height:240px; display:grid; grid-template-rows:minmax(0,1fr) auto minmax(0,1fr); gap:6px;
      }
      .matein4-clock-paddles > .matein4-clock-side {
        width:100%; border-radius:12px; font-size:clamp(1.7rem,8vw,4.4rem);
        opacity:1; touch-action:manipulation;
      }
      .matein4-clock-paddles > .matein4-clock-side:first-child { transform:rotate(180deg); }
      .matein4-clock-pause { display:none; justify-self:center; touch-action:none; user-select:none; }
      .matein4-clock-screen.clock-running > :not(.matein4-clock-paddles) { display:none; }
      .matein4-clock-screen.clock-running .matein4-clock-pause { display:inline-flex; }
      .matein4-clock-side { justify-content:center; font-variant-numeric:tabular-nums; }
      .matein4-scan-board { display:grid; grid-template-columns:repeat(8,minmax(0,1fr)); width:100%; aspect-ratio:1; }
      .matein4-scan-board button { position:relative; border:0; padding:0; border-radius:0; min-width:0; min-height:0; }
      .matein4-scan-board .light { background:var(--light-square); }
      .matein4-scan-board .dark { background:var(--dark-square); }
      .matein4-scan-board [aria-pressed=true] { box-shadow:inset 0 0 0 3px var(--accent); }
      .matein4-scan-board img { width:100%; height:100%; object-fit:contain; pointer-events:none; }
      .matein4-uncertain { position:absolute; top:1px; right:2px; background:var(--panel-solid); color:var(--text); padding:0 3px; font-size:.75rem; }
      .matein4-scan-fen { display:block; font-family:monospace; overflow-wrap:anywhere; margin:8px 0; }
    `;
    document.head.append(style);
    let scheduled = false;
    const update = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => { scheduled = false; install(); });
    };
    new MutationObserver(update).observe(document.body, {childList: true, subtree: true});
    addEventListener("hashchange", update);
    install();
  }, {once: true});
})();
