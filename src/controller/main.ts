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
/** a full-speed camera turn needs this many px of drag per frame-ish */
const LOOK_PX = 9;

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
  cam: 0,
  jump: false,
  action: false,
  ability: false,
  rtt: null as number | null,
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
      $("#ability-name").textContent = msg.enabled ? msg.ability : `${msg.ability} · presto`;
      $<HTMLButtonElement>("#ability").disabled = !msg.enabled;
      break;
    case "buzz":
      vibrate(clamp(msg.ms, 5, 300));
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
        : "In viaggio";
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
    const s = stickFromDrag(dx, dy, R);
    state.x = s.x;
    state.y = s.y;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  zone.addEventListener("pointerup", (e) => e.pointerId === id && release());
  zone.addEventListener("pointercancel", (e) => e.pointerId === id && release());
}

/** Drag on the right half to turn the camera. */
function setupLook() {
  const zone = $("#look-zone");
  let id: number | null = null;
  let lastX = 0;
  let lastT = 0;
  zone.addEventListener("pointerdown", (e) => {
    if (id !== null) return;
    id = e.pointerId;
    zone.setPointerCapture(e.pointerId);
    lastX = e.clientX;
    lastT = performance.now();
  });
  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const now = performance.now();
    const frames = Math.max(1, (now - lastT) / 16.7);
    state.cam = clamp((e.clientX - lastX) / LOOK_PX / frames, -1, 1);
    lastX = e.clientX;
    lastT = now;
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    state.cam = 0;
  };
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);
  // a finger resting still should not keep turning
  window.setInterval(() => {
    if (id !== null && performance.now() - lastT > 80) state.cam = 0;
  }, 50);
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
    const msg: ToScreen = {
      t: "input",
      x: r(state.x),
      y: r(state.y),
      c: r(state.cam),
      j: state.jump ? 1 : 0,
      a: state.action ? 1 : 0,
      k: state.ability ? 1 : 0,
    };
    const key = `${msg.x}|${msg.y}|${msg.c}|${msg.j}|${msg.a}|${msg.k}`;
    const now = performance.now();
    if (key !== last || now - lastSent > KEEPALIVE_MS) {
      send(msg);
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
