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
  const chatEnabled = false;
  let clockSettings = {seconds: [300, 300], increment: [0, 0], delay: [0, 0]};
  let modal;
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
    const layout = puzzleSidebar.parentElement;
    const previous = parseFloat(puzzleSidebar.style.paddingTop) || 0;
    const previousGap = parseFloat(layout.style.getPropertyValue("--ios-puzzle-action-gap")) || 0;
    const bottom = replay.getBoundingClientRect().bottom + scrollY - previous - previousGap;
    const spare = Math.max(0, Math.floor(innerHeight - bottom - 20));
    const gap = matchMedia("(max-width:760px)").matches ? Math.min(32, spare) : 0;
    layout.style.setProperty("--ios-puzzle-action-gap", gap + "px");
    puzzleSidebar.style.paddingTop = spare - gap + "px";
  }

  function fitChat() {
    const chat = chatEnabled ? document.querySelector(".global-chat-panel") : null;
    if (!chat) return;
    chat.style.setProperty("--ios-chat-top", (window.visualViewport?.offsetTop ?? 0) + "px");
    chat.style.setProperty("--ios-chat-height", (window.visualViewport?.height ?? innerHeight) + "px");
  }

  addEventListener("resize", placePuzzleReplay);
  addEventListener("resize", fitChat);
  addEventListener("resize", centerFriendPlay);
  window.visualViewport?.addEventListener("resize", fitChat);
  window.visualViewport?.addEventListener("scroll", fitChat);

  function centerFriendPlay() {
    const setup = document.querySelector(".play-hub.setup-active");
    if (!setup) return;
    const friend = setup.querySelector(".friend-settings-slot :is(.invite-friends-option,.friend-selection-field)");
    if (!friend) {
      setup.style.removeProperty("--ios-play-offset");
      return;
    }
    const bounds = friend.getBoundingClientRect();
    const previous = parseFloat(setup.style.getPropertyValue("--ios-play-offset")) || 0;
    const center = bounds.top + scrollY + bounds.height / 2 - previous;
    setup.style.setProperty("--ios-play-offset", Math.max(0, Math.round(innerHeight / 2 - center)) + "px");
  }

  let replaySlider;
  const replayWatcher = new MutationObserver(updateReplayButtons);

  function updateReplayButtons() {
    const bar = replaySlider?.parentElement;
    if (!bar) return;
    bar.querySelector("[data-replay-bound=min]").disabled =
      replaySlider.disabled || replaySlider.value === replaySlider.min;
    bar.querySelector("[data-replay-bound=max]").disabled =
      replaySlider.disabled || replaySlider.value === replaySlider.max;
  }

  function installReplayButtons() {
    const slider = document.querySelector('.puzzle-review-bar > input[type="range"]');
    if (replaySlider === slider) return;
    replayWatcher.disconnect();
    replaySlider = slider;
    if (!slider) return;
    for (const [bound, title, path] of [
      ["min", "First puzzle position", "m11 17-5-5 5-5m7 10-5-5 5-5"],
      ["max", "Last puzzle position", "m6 17 5-5-5-5m7 10 5-5-5-5"],
    ]) {
      const jump = button("", () => {
        // Use the native setter so the site's controlled range handles the change.
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(slider, slider[bound]);
        slider.dispatchEvent(new Event("input", {bubbles: true}));
      });
      jump.dataset.replayBound = bound;
      jump.setAttribute("aria-label", title);
      jump.title = title;
      jump.append(toolIcon(`<path d="${path}"/>`));
      if (bound === "min") slider.parentElement.prepend(jump);
      else slider.parentElement.append(jump);
    }
    replayWatcher.observe(slider, {attributes: true, attributeFilter: ["value", "max", "disabled"]});
    updateReplayButtons();
  }

  function installPuzzleSwitch() {
    const layout = document.querySelector(".puzzle-layout,.guess-eval-layout");
    const page = layout?.closest("#workspace > div > div");
    if (!page || page.querySelector(".matein4-puzzle-switch")) return;
    const selected = layout.matches(".guess-eval-layout") ? "puzzles/eval"
      : layout.matches(".daily-puzzle-layout") ? "puzzles/daily" : "puzzles";
    const group = make("div", "", "segmented-control matein4-puzzle-switch");
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Puzzle modes");
    for (const [route, text] of [["puzzles", "Puzzles"], ["puzzles/eval", "Guess the eval"], ["puzzles/daily", "Daily Puzzle"]]) {
      const item = button(text, () => {
        if (route === selected) return;
        location.hash = route;
        scrollTo(0, 0);
      }, "");
      item.setAttribute("aria-pressed", String(route === selected));
      group.append(item);
    }
    page.prepend(group);
  }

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
    const players = sidebar.querySelector('[data-nav="players"]');
    if (players && !sidebar.querySelector('[data-ios-tool="clock"]')) {
      const item = button("", () => {
        document.querySelector(".sidebar-scrim")?.click();
        openClock();
      }, "");
      item.dataset.iosTool = "clock";
      item.append(toolIcon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'), make("span", "Chess clock"));
      players.after(item);
    }
    const setupPosition = document.querySelector('.analysis-tools-menu > button[aria-label="Edit position"]');
    if (setupPosition && !setupPosition.parentElement.querySelector(".matein4-scan-trigger")) {
      const camera = button("", openScanner, "matein4-scan-trigger");
      camera.setAttribute("aria-label", "Scan a board");
      camera.title = "Scan a board";
      camera.append(toolIcon('<path d="M14 4h-4L8 7H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>'));
      setupPosition.after(camera);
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
    const chat = chatEnabled ? document.querySelector(".global-chat-panel") : null;
    if (chat) {
      document.querySelector(".sidebar-scrim")?.click();
      fitChat();
    }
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

    installPuzzleSwitch();
    installReplayButtons();
    centerFriendPlay();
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


  }

  function dialog(title, onClose, showHeader = true) {
    modal?.close();
    const existing = document.querySelector(".app");
    if (!existing) return;
    const view = make("dialog", "", "matein4-native-dialog");
    if (showHeader) {
      const heading = make("h2", title);
      heading.id = "matein4-native-title";
      view.setAttribute("aria-labelledby", heading.id);
      const header = make("div", "", "matein4-native-header");
      header.append(heading, button("Close", () => view.close()));
      view.append(header);
    } else {
      view.setAttribute("aria-label", title);
    }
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
      const key = button("", () => send("clockPress", {side: index}), "btn secondary matein4-clock-side");
      key.dataset.clockSide = index;
      key.setAttribute("aria-label", side + " clock");
      const time = make("span", "", "matein4-clock-time");
      const flag = make("span", "", "matein4-clock-flag");
      flag.hidden = true;
      flag.append(toolIcon('<path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>'));
      key.append(time, flag);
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
      const expired = clockState.flagged === side;
      const [time, flag] = key.children;
      if (time.textContent !== display) time.textContent = display;
      flag.hidden = !expired;
      const name = side === 0 ? "White" : "Black";
      const accessible = `${name} clock, ${display}${expired ? ", out of time" : ""}`;
      if (key.getAttribute("aria-label") !== accessible) key.setAttribute("aria-label", accessible);
      key.disabled = clockState.flagged !== null || (clockState.hasStarted && clockState.side !== side);
      key.classList.toggle("clock-active-side", clockState.running && clockState.side === side);
    }
    refreshClock?.();
  }

  function openClock() {
    const view = dialog("Chess clock", () => {
      refreshClock = undefined;
      send("clockClose");
    }, false);
    if (!view) return;
    view.classList.add("matein4-clock-screen");

    const menu = button("", () => {
      view.close();
      document.getElementById("mobile-navigation-trigger")?.click();
    }, "icon-btn matein4-clock-menu");
    menu.append(toolIcon('<path d="M4 6h16M4 12h16M4 18h16"/>'));
    menu.setAttribute("aria-label", "Open navigation");

    const row = make("div", "", "matein4-clock-paddles");
    const [white, black] = clockButtons();
    const commands = make("div", "", "matein4-clock-toolbar");
    const status = make("span", "", "sr-only");
    status.setAttribute("role", "status");

    const panel = make("section", "", "matein4-clock-panel");
    panel.hidden = true;
    panel.setAttribute("aria-label", "Clock settings");
    function showPanel(...children) {
      panel.replaceChildren(...children);
      panel.hidden = false;
      row.inert = true;
      menu.inert = true;
      panel.querySelector("button")?.focus();
    }
    function dismissPanel(trigger) {
      panel.hidden = true;
      row.inert = false;
      menu.inert = false;
      trigger.focus();
    }

    function iconControl(title, markup, activate, className = "") {
      const control = button("", activate, "icon-btn " + className);
      control.setAttribute("aria-label", title);
      control.title = title;
      control.append(toolIcon(markup));
      return control;
    }
    const pause = iconControl("Pause", '<path d="M9 5v14M15 5v14"/>', () => send("clockPause"));

    const reset = iconControl("Reset", '<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5"/>', () => {
      showPanel(make("h2", "Reset clock?"), button("Cancel", () => dismissPanel(reset)),
        button("Confirm reset", () => {
          send("clockReset", clockSettings);
          dismissPanel(reset);
        }, "btn"));
    });

    function configure(settings) {
      clockSettings = settings;
      send("clockReset", clockSettings);
      dismissPanel(time);
    }

    function showCustom() {
      const settings = make("div", "", "matein4-clock-custom");
      const players = ["White", "Black"].map((name, index) => {
        const side = make("fieldset");
        side.append(make("legend", name));
        const inputs = {
          minutes: number(Math.floor(clockSettings.seconds[index] / 60), 0, 1440),
          seconds: number(clockSettings.seconds[index] % 60, 0, 59),
          increment: number(clockSettings.increment[index], 0, 3600),
          delay: number(clockSettings.delay[index], 0, 3600),
        };
        inputs.minutes.step = inputs.seconds.step = "1";
        for (const [key, text] of Object.entries({
          minutes: "Minutes", seconds: "Seconds", increment: "Increment (sec)", delay: "Delay (sec)",
        })) side.append(label(text, inputs[key]));
        settings.append(side);
        return inputs;
      });
      const error = make("p");
      error.setAttribute("role", "status");
      showPanel(make("h2", "Custom time controls"), settings, error, button("Back", showPresets),
        button("Start", () => {
          for (const player of players) {
            for (const input of Object.values(player)) if (!input.reportValidity()) return;
          }
          const seconds = players.map(side => side.minutes.valueAsNumber * 60 + side.seconds.valueAsNumber);
          if (seconds.some(value => value < 1 || value > 86400)) {
            error.textContent = "Enter a time from 1 second to 24 hours for each player.";
            return;
          }
          configure({seconds, increment: players.map(side => side.increment.valueAsNumber),
            delay: players.map(side => side.delay.valueAsNumber)});
        }, "btn"));
    }

    function showPresets() {
      const presets = make("div", "", "matein4-clock-presets");
      for (const [minutes, increment] of [[1, 0], [2, 1], [3, 0], [3, 2], [5, 0], [5, 3], [10, 0], [15, 10], [30, 0], [90, 30]]) {
        presets.append(button(`${minutes}+${increment}`, () => configure({
          seconds: [minutes * 60, minutes * 60], increment: [increment, increment], delay: [0, 0],
        })));
      }
      showPanel(make("h2", "Time controls"), presets, button("Custom", showCustom, "btn"),
        button("Cancel", () => dismissPanel(time)));
    }

    const time = iconControl("Time controls", '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', showPresets);
    commands.append(reset, pause, time);
    row.append(white, commands, black);
    view.append(row, menu, status, panel);
    refreshClock = () => {
      const state = clockState;
      const side = state.side === 0 ? "White" : "Black";
      const message = state.flagged !== null ? `${state.flagged === 0 ? "White" : "Black"} ran out of time.`
        : state.running ? `${side} to move` : `Paused · ${side} to move`;
      if (status.textContent !== message) status.textContent = message;
      view.classList.toggle("clock-running", state.running);
      pause.hidden = !state.running;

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
      .home-free-copy { grid-template-columns:max-content 1fr; column-gap:.4em; }
      .home-free-copy > strong { white-space:nowrap; }
      .home-free-copy > strong:first-child::after { content:" ·"; margin-inline-start:.25em; }
      .home-free-copy > p { grid-column:1 / -1; }
      .app .home-page.home-dashboard > .home-welcome {
        margin-bottom:calc((clamp(10px,2dvh,22px) + 1cm + .5in - var(--home-gap)) / 2);
      }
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
      .matein4-puzzle-switch {
        display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); margin:0 0 12px;
      }
      .matein4-puzzle-switch > button { min-height:44px; padding-inline:4px; }
      div:has(> .matein4-puzzle-switch) > .page-title { display:none; }
      .puzzle-sidebar > .puzzle-replay-card { order:-1; }
      .app .puzzle-sidebar .puzzle-replay-card :is(.puzzle-replay-heading,.puzzle-moves) { display:none; }
      .puzzle-sidebar .puzzle-replay-card .puzzle-review-bar { gap:6px; }
      .puzzle-sidebar .puzzle-replay-card .puzzle-review-bar > button {
        flex:0 0 44px; min-height:44px; justify-content:center; padding:4px;
      }
      .puzzle-review-bar > input { flex:1 1 0; }
      .puzzle-layout .board-column > .puzzle-actions-mobile {
        margin-top:calc(8px + var(--ios-puzzle-action-gap,0px));
      }
      .puzzle-sidebar > .puzzle-practice-card { margin-top:12px !important; }
      @media(max-width:760px) and (orientation:portrait) {
        .app .puzzle-layout:has(.puzzle-practice-card) .board-frame {
          max-width:max(180px,calc(100dvh - 440px)) !important;
        }
      }
      .app :is(.analysis-layout,.research-layout,.game-review-layout)
        > .board-column:has(> :is(.board-with-eval,.review-board-eval) > .eval-meter) > .board-navigation {
        margin-inline-start:0; width:calc(var(--actual-board-width,calc(100% - 29px)) + 29px); max-width:100%;
      }
      .app .play-hub.setup-active { margin-block-start:var(--ios-play-offset,0px); }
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
      .app .topbar-right > .matein4-login { border:1px solid #ff586f; }
      ${chatEnabled ? "" : "#sidebar-chat, .chat-launcher, .global-chat-panel, .room-chat { display:none !important; }"}
      .app .chat-dock-heading > .matein4-login { margin-inline-start:auto; }
      .profile-segments > button[hidden] { display:none; }
      .app:has(> .global-chat-panel) > :is(.workspace-shell,.sidebar,.sidebar-scrim,.skip-link) { visibility:hidden; }
      .app > .global-chat-panel {
        inset:var(--ios-chat-top,0px) 0 auto !important;
        width:100% !important; height:var(--ios-chat-height,100dvh) !important;
        min-width:0; box-sizing:border-box; overflow:hidden; gap:8px;
        border:0; border-radius:0; box-shadow:none; background:var(--base);
        padding:12px 12px max(12px,env(safe-area-inset-bottom));
      }
      .global-chat-panel > :not(.chat-dock-messages) { flex-shrink:0; min-width:0; }
      .global-chat-panel .chat-dock-messages { min-height:0; overscroll-behavior:contain; }
      .global-chat-panel .chat-entry { min-width:0; }
      .global-chat-panel .chat-compose input { font-size:16px; }
      .global-chat-panel :is(.chat-edge,.chat-resize-handle) { display:none; }
      .global-chat-panel .chat-dock-heading { cursor:default; }
      .sidebar nav [data-ios-tool="clock"] { --nav-color:#28a150; }
      .analysis-summary-row:has(.matein4-scan-trigger) { grid-template-columns:auto minmax(0,1fr); }
      .analysis-tools-menu:has(> .matein4-scan-trigger) {
        grid-column:1 / -1; width:100%; box-sizing:border-box;
        justify-content:center; gap:clamp(4px,2vw,12px);
      }
      .analysis-tools-menu:has(> .matein4-scan-trigger) > button { width:44px; height:44px; }
      .board-square { -webkit-touch-callout:none; }
      .matein4-native-dialog::backdrop { background:#0009; }
      .matein4-native-header { display:flex; justify-content:space-between; align-items:center; gap:8px; }
      .matein4-native-header h2 { margin:0; }
      .matein4-native-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:8px 0; }
      .matein4-native-dialog label { display:grid; gap:4px; margin:8px 0; }
      .matein4-native-dialog input, .matein4-native-dialog select { min-width:0; }
      .matein4-native-dialog.matein4-clock-screen[open] {
        position:fixed; inset:0; width:100%; max-width:none; height:100dvh; max-height:none;
        border:0; border-radius:0; padding:0; overflow:hidden;
      }
      .matein4-clock-menu {
        position:absolute; top:10px; left:10px; width:44px; height:44px;
        color:white; background:#b71f39; border:1px solid #b71f39; z-index:1;
      }
      .matein4-clock-paddles {
        height:100%; display:grid; grid-template-rows:minmax(0,1fr) auto minmax(0,1fr);
      }
      .matein4-clock-toolbar {
        display:flex; justify-content:center; align-items:center; gap:16px;
        padding:2px 8px; background:#b71f39;
      }
      .matein4-clock-toolbar .icon-btn { width:44px; height:44px; color:white; border-color:transparent; }
      .matein4-clock-toolbar [hidden] { display:none; }
      .matein4-clock-paddles > .matein4-clock-side {
        width:100%; height:100%; margin:0; padding:0; border:14px solid transparent; border-radius:0;
        font-size:clamp(3.5rem,min(23vw,24dvh),11rem); opacity:1; touch-action:manipulation; box-shadow:none;
      }
      .matein4-clock-paddles > [data-clock-side="0"] { background:#fff; color:#101010; }
      .matein4-clock-paddles > [data-clock-side="1"] {
        background:#0a0a0a; color:#fff; padding-block-end:env(safe-area-inset-bottom);
      }
      .clock-running .matein4-clock-paddles > [data-clock-side="0"]:disabled { color:#606060; }
      .clock-running .matein4-clock-paddles > [data-clock-side="1"]:disabled { color:#a7a7a7; }
      .matein4-clock-paddles > .clock-active-side { border-color:#1bc347; }
      .matein4-clock-panel {
        position:absolute; z-index:2; inset:50% auto auto 50%; transform:translate(-50%,-50%);
        width:min(92%,420px); max-height:90%; overflow:auto; box-sizing:border-box;
        background:var(--panel-solid); padding:14px; border:1px solid var(--border);
        border-radius:var(--radius); box-shadow:0 10px 32px #0008;
      }
      .matein4-clock-panel > .btn { margin:4px; }
      .matein4-clock-presets { display:grid; gap:6px; margin-bottom:12px; }
      .matein4-clock-custom { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
      .matein4-clock-custom fieldset { min-width:0; margin:0; padding:8px; border:1px solid var(--border); }
      .matein4-clock-custom input { width:100%; }
      .matein4-clock-side {
        flex-direction:column; justify-content:center; gap:10px;
        line-height:1; font-variant-numeric:tabular-nums;
      }
      .matein4-clock-flag { color:#df2d49; }
      .matein4-clock-flag > svg { display:block; width:36px; height:36px; }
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
