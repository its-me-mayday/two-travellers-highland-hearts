import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/rubik";
import "../shared/base.css";
import "./controller.css";

import { joinRoom, RoomNotFoundError, type Conn } from "../shared/transport";
import {
  HEROES,
  clamp,
  isHero,
  isValidCode,
  normalizeCode,
  stickCurve,
  stickFromDrag,
  type HeroIndex,
  type Phase,
  type ToController,
  type ToScreen,
} from "../shared/protocol";

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const HERO_KEY = "two-travellers:hero";
const tokenKey = (code: string, hero: number) => `two-travellers:token:${code}:${hero}`;

const SEND_EVERY_MS = 33; // ~30 Hz
const KEEPALIVE_MS = 250;
const PING_EVERY_MS = 1000;
const LOST_AFTER_MS = 4000;
/** a touch on the look zone shorter and smaller than this is a tap */
const TAP_MS = 220;
const TAP_PX = 12;

// ---------------------------------------------------------------- state

const state = {
  code: "",
  hero: 0 as HeroIndex,
  conn: null as Conn | null,
  joined: false,
  leaving: false,
  phase: "lobby" as Phase,
  present: [false, false] as [boolean, boolean],
  x: 0,
  y: 0,
  /** look drag not yet sent, radians */
  lookX: 0,
  lookY: 0,
  /** recenter taps, wraps at 256 */
  taps: 0,
  jump: false,
  action: false,
  ability: false,
  rtt: null as number | null,
  /** the current objective from the screen */
  hint: "",
  lastPong: 0,
};

const vibrate = (ms: number | number[]) => navigator.vibrate?.(ms);

function send(msg: ToScreen) {
  state.conn?.send(msg);
}

// ---------------------------------------------------------------- join form

function setupJoin() {
  const params = new URLSearchParams(location.search);
  const fromUrl = normalizeCode(params.get("room") ?? "");
  const codeInput = $<HTMLInputElement>("#code");

  if (isValidCode(fromUrl)) {
    state.code = fromUrl;
    $("#code-field").hidden = true;
    $("#room-line").hidden = false;
    $("#room-code").textContent = fromUrl;
    codeInput.required = false;
  }
  codeInput.addEventListener("input", () => (codeInput.value = normalizeCode(codeInput.value)));

  const saved = Number(localStorage.getItem(HERO_KEY));
  if (isHero(saved)) ($(`input[name="hero"][value="${saved}"]`) as HTMLInputElement).checked = true;

  $("#join-form").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!state.code) {
      const c = normalizeCode(codeInput.value);
      if (!isValidCode(c)) return showJoinError("Il codice è di 4 caratteri, lo trovi sullo schermo del PC.");
      state.code = c;
    }
    const picked = document.querySelector<HTMLInputElement>('input[name="hero"]:checked');
    const hero = Number(picked?.value);
    if (!isHero(hero)) return showJoinError("Scegli se sei Luca o Nicole.");
    state.hero = hero;
    localStorage.setItem(HERO_KEY, String(hero));
    connect(true);
  });
}

function showJoinError(msg: string) {
  $("#join-error").textContent = msg;
}

function resetJoinButton() {
  const btn = $<HTMLButtonElement>("#join-btn");
  btn.disabled = false;
  btn.textContent = "Si parte";
}

// ---------------------------------------------------------------- fullscreen

async function goFullscreen() {
  if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape");
  } catch {
    /* not allowed here (iOS Safari): see the home-screen tip */
  }
}

const isLandscape = () => matchMedia("(orientation: landscape)").matches;
const isStandalone = () =>
  matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
const canFullscreen = () => !!document.documentElement.requestFullscreen;

// Browsers only grant fullscreen from a tap.
document.addEventListener(
  "pointerdown",
  () => {
    if (document.body.classList.contains("is-playing") && isLandscape() && canFullscreen()) goFullscreen();
  },
  { capture: true },
);

const TIP_KEY = "two-travellers:fs-tip";
function maybeShowFullscreenTip() {
  const ios = /iPhone|iPod/.test(navigator.userAgent);
  if (!ios || isStandalone() || canFullscreen() || localStorage.getItem(TIP_KEY)) return;
  if (isLandscape()) $("#fs-tip").hidden = false;
}
matchMedia("(orientation: landscape)").addEventListener("change", maybeShowFullscreenTip);
$("#fs-tip-close").addEventListener("click", () => {
  localStorage.setItem(TIP_KEY, "1");
  $("#fs-tip").hidden = true;
});

// ---------------------------------------------------------------- connection

async function connect(firstTime: boolean) {
  const btn = $<HTMLButtonElement>("#join-btn");
  if (firstTime) {
    btn.disabled = true;
    btn.textContent = "Mi collego…";
    showJoinError("");
  }
  try {
    const conn = await joinRoom(state.code);
    if (state.leaving) return conn.close();
    attach(conn);
    send({ t: "hello", hero: state.hero, token: sessionStorage.getItem(tokenKey(state.code, state.hero)) ?? undefined });
  } catch (e) {
    if (firstTime) {
      resetJoinButton();
      showJoinError(
        e instanceof RoomNotFoundError
          ? "Nessuna stanza con questo codice. Controlla lo schermo del PC."
          : "Non riesco a collegarmi. Telefono e PC sono sulla stessa rete Wi-Fi?",
      );
    } else {
      scheduleReconnect(e instanceof RoomNotFoundError);
    }
  }
}

function attach(conn: Conn) {
  state.conn = conn;
  state.lastPong = performance.now();
  conn.onMessage((raw) => onMessage(raw as ToController));
  conn.onClose(() => {
    if (state.conn !== conn) return;
    state.conn = null;
    if (state.joined && !state.leaving) scheduleReconnect(false);
  });
}

let reconnectTimer: number | undefined;

function scheduleReconnect(screenMissing: boolean) {
  if (state.leaving) return;
  $("#conn").hidden = false;
  $("#conn-msg").textContent = screenMissing
    ? "Lo schermo non risponde. Tieni aperta la pagina sul PC: appena torna, rientro da solo."
    : "Mi ricollego allo schermo…";
  window.clearTimeout(reconnectTimer);
  reconnectTimer = window.setTimeout(() => connect(false), 1500);
}

function onMessage(msg: ToController) {
  if (!msg || typeof msg !== "object") return;
  switch (msg.t) {
    case "welcome":
      state.joined = true;
      state.hero = msg.hero;
      state.taps = 0; // the screen starts counting again for this connection
      state.lookX = state.lookY = 0;
      sessionStorage.setItem(tokenKey(state.code, msg.hero), msg.token);
      document.body.dataset.hero = String(msg.hero);
      $("#me").textContent = HEROES[msg.hero].name;
      $("#conn").hidden = true;
      setPhase(msg.phase);
      showPad();
      break;
    case "error": {
      const other = HEROES[1 - state.hero].name;
      const text =
        msg.code === "hero_taken"
          ? `${HEROES[state.hero].name} ha già un telefono collegato. Sei ${other}?`
          : "Scegli se sei Luca o Nicole.";
      if (state.joined) {
        state.leaving = true;
        $("#conn").hidden = false;
        $("#conn-msg").textContent = text;
      } else {
        resetJoinButton();
        showJoinError(text);
      }
      break;
    }
    case "pong": {
      const now = performance.now();
      state.lastPong = now;
      const sample = now - msg.ts;
      state.rtt = state.rtt === null ? sample : state.rtt * 0.7 + sample * 0.3;
      $("#ping").textContent = `${Math.round(state.rtt)} ms`;
      break;
    }
    case "phase":
      setPhase(msg.phase);
      break;
    case "lobby":
      state.present = msg.present;
      setPhase(state.phase);
      break;
    case "layout":
      $("#ability-name").textContent = msg.enabled ? `${msg.ability} · tieni premuto` : `${msg.ability} · presto`;
      $<HTMLButtonElement>("#ability").disabled = !msg.enabled;
      break;
    case "buzz":
      vibrate(clamp(msg.ms, 5, 300));
      break;
    case "hint":
      state.hint = msg.text;
      setPhase(state.phase);
      break;
  }
}

function setPhase(phase: Phase) {
  state.phase = phase;
  const other = HEROES[1 - state.hero].name;
  const bothHere = state.present[0] && state.present[1];
  const start = $<HTMLButtonElement>("#start");
  start.hidden = phase !== "lobby";
  start.disabled = !bothHere;
  $("#status").textContent =
    phase === "lobby"
      ? bothHere
        ? "Ci siete tutti e due"
        : `Aspettiamo ${other}`
      : phase === "paused"
        ? `In pausa: aspettiamo ${other}`
        : state.hint || "In viaggio";
}

// ---------------------------------------------------------------- pad

function showPad() {
  document.body.classList.add("is-playing");
  $("#join").hidden = true;
  $("#pad").hidden = false;
  $("#rotate").hidden = false; // CSS shows it only in portrait
  keepAwake();
  maybeShowFullscreenTip();
}

/** Floating joystick: it appears where the thumb lands. */
function setupStick() {
  const zone = $("#stick-zone");
  const stick = $("#stick");
  const knob = $("#stick-knob");
  let id: number | null = null;
  let ox = 0;
  let oy = 0;
  const radius = () => stick.offsetWidth / 2;

  const place = (x: number, y: number) => {
    const r = zone.getBoundingClientRect();
    stick.style.left = `${x - r.left}px`;
    stick.style.top = `${y - r.top}px`;
  };
  const release = () => {
    id = null;
    state.x = state.y = 0;
    knob.style.transform = "";
    zone.classList.remove("is-active");
  };

  zone.addEventListener("pointerdown", (e) => {
    if (id !== null) return;
    id = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    ox = e.clientX;
    oy = e.clientY;
    place(ox, oy);
    zone.classList.add("is-active");
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const R = radius();
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const len = Math.hypot(dx, dy);
    if (len > R) {
      // drag the base along so the thumb never runs off the stick
      ox += (dx / len) * (len - R);
      oy += (dy / len) * (len - R);
      place(ox, oy);
      dx = e.clientX - ox;
      dy = e.clientY - oy;
    }
    const raw = stickFromDrag(dx, dy, R);
    const s = stickCurve(raw.x, raw.y);
    state.x = s.x;
    state.y = s.y;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  zone.addEventListener("pointerup", (e) => e.pointerId === id && release());
  zone.addEventListener("pointercancel", (e) => e.pointerId === id && release());
}

/**
 * Right half: drag to look around (the camera follows the finger, like a
 * touchpad), tap to put the camera back behind you. Left alone, the screen
 * brings the camera back behind on its own after a moment.
 */
function setupLook() {
  const zone = $("#look-zone");
  let id: number | null = null;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;
  let downT = 0;
  zone.addEventListener("pointerdown", (e) => {
    if (id !== null) return;
    id = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    lastX = downX = e.clientX;
    lastY = downY = e.clientY;
    downT = performance.now();
    zone.classList.add("is-active");
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    // a drag across the whole zone turns about half a circle
    const yawPerPx = (Math.PI * 1.1) / Math.max(200, zone.clientWidth);
    const pitchPerPx = 1.1 / Math.max(150, zone.clientHeight);
    state.lookX += (e.clientX - lastX) * yawPerPx;
    state.lookY += (e.clientY - lastY) * pitchPerPx;
    lastX = e.clientX;
    lastY = e.clientY;
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    zone.classList.remove("is-active");
    const quick = performance.now() - downT < TAP_MS;
    const still = Math.hypot(e.clientX - downX, e.clientY - downY) < TAP_PX;
    if (e.type === "pointerup" && quick && still) {
      state.taps = (state.taps + 1) % 256;
      vibrate(12);
      zone.classList.remove("tapped");
      void zone.offsetWidth; // restart the ripple
      zone.classList.add("tapped");
    }
  };
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);
}

function setupButton(el: HTMLElement, key: "jump" | "action" | "ability", buzz: number) {
  const on = (e: PointerEvent) => {
    e.preventDefault();
    if ((el as HTMLButtonElement).disabled) return;
    el.setPointerCapture(e.pointerId);
    state[key] = true;
    el.classList.add("is-down");
    vibrate(buzz);
  };
  const off = () => {
    state[key] = false;
    el.classList.remove("is-down");
  };
  el.addEventListener("pointerdown", on);
  el.addEventListener("pointerup", off);
  el.addEventListener("pointercancel", off);
  el.addEventListener("lostpointercapture", off);
}

function startLoops() {
  let last = "";
  let lastSent = 0;
  window.setInterval(() => {
    if (!state.conn || !state.joined) return;
    const r = (v: number) => Math.round(v * 100) / 100;
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const msg = {
      t: "input" as const,
      x: r(state.x),
      y: r(state.y),
      lx: r3(state.lookX),
      ly: r3(state.lookY),
      r: state.taps,
      j: (state.jump ? 1 : 0) as 0 | 1,
      a: (state.action ? 1 : 0) as 0 | 1,
      k: (state.ability ? 1 : 0) as 0 | 1,
    } satisfies ToScreen;
    const key = `${msg.x}|${msg.y}|${msg.r}|${msg.j}|${msg.a}|${msg.k}`;
    const looking = msg.lx !== 0 || msg.ly !== 0;
    const now = performance.now();
    if (looking || key !== last || now - lastSent > KEEPALIVE_MS) {
      send(msg);
      // look deltas add up on the screen: only drop what was actually sent
      state.lookX -= msg.lx;
      state.lookY -= msg.ly;
      last = key;
      lastSent = now;
    }
  }, SEND_EVERY_MS);

  let tick = 0;
  window.setInterval(() => {
    if (!state.conn || !state.joined) return;
    if (performance.now() - state.lastPong > LOST_AFTER_MS) {
      state.conn.close(); // triggers reconnect
      return;
    }
    send({ t: "ping", ts: performance.now() });
    if (++tick % 2 === 0 && state.rtt !== null) send({ t: "rtt", ms: Math.round(state.rtt) });
  }, PING_EVERY_MS);
}

// ---------------------------------------------------------------- misc

let wakeLock: WakeLockSentinel | null = null;

async function keepAwake() {
  try {
    if (!wakeLock && "wakeLock" in navigator) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    }
  } catch {
    /* not available on plain http or older browsers */
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.joined) keepAwake();
});

document.addEventListener("contextmenu", (e) => e.preventDefault());

// Block zoom and scrolling while playing: pinch, double-tap, multi-touch pans.
for (const ev of ["gesturestart", "gesturechange", "gestureend"]) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });
document.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length > 1 || document.body.classList.contains("is-playing")) e.preventDefault();
  },
  { passive: false },
);

$("#start").addEventListener("click", () => send({ t: "start" }));
$("#leave").addEventListener("click", () => {
  state.leaving = true;
  state.conn?.close();
  const url = new URL(location.href);
  url.searchParams.delete("room");
  location.href = url.toString();
});

setupJoin();
setupStick();
setupLook();
setupButton($("#jump"), "jump", 15);
setupButton($("#action"), "action", 20);
setupButton($("#ability"), "ability", 25);
startLoops();
