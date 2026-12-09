import "@fontsource-variable/fraunces/full-italic.css";
import "@fontsource-variable/fraunces/full.css";
import "@fontsource-variable/rubik";
import "../shared/base.css";
import "./screen.css";

import QRCode from "qrcode";
import { GameRoom } from "./room";
import { hostRoom, netMode, RoomTakenError, type Host } from "../shared/transport";
import { HEROES, isValidCode, randomCode, type HeroIndex } from "../shared/protocol";
import type { Game } from "../game/game";
import { attachKeyboard, keyboardInput, keyboardLook, mergeInput, mergeLook } from "../game/keyboard";

// The 3D game (three.js + Rapier WASM) loads in the background while people join.
const gameModule = import("../game/game");

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const SESSION_KEY = "two-travellers:screen-code";
const keysMode = new URLSearchParams(location.search).has("keys");

async function openRoom(): Promise<Host> {
  // After a reload keep the same code, so the phones reconnect on their own.
  const previous = sessionStorage.getItem(SESSION_KEY);
  if (previous && isValidCode(previous)) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return await hostRoom(previous);
      } catch (e) {
        if (!(e instanceof RoomTakenError)) throw e;
        await new Promise((r) => setTimeout(r, 1500)); // the broker may still hold it
      }
    }
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await hostRoom(randomCode());
    } catch (e) {
      if (!(e instanceof RoomTakenError)) throw e;
    }
  }
  throw new Error("no free room code");
}

function joinUrl(code: string): string {
  const url = new URL("play.html", location.href);
  url.search = "";
  url.searchParams.set("room", code);
  if (netMode() === "local") url.searchParams.set("net", "local");
  return url.toString();
}

async function showJoinInfo(code: string) {
  const url = joinUrl(code);
  $("#qr").innerHTML = await QRCode.toString(url, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#16212a", light: "#eef1ec" },
  });
  $("#qr").title = url;
  const link = $<HTMLAnchorElement>("#link");
  const base = new URL("play.html", location.href);
  base.search = netMode() === "local" ? "?net=local" : "";
  link.href = base.toString();
  link.textContent = base.host + base.pathname;
  $("#code").innerHTML = [...code].map((c) => `<span>${c}</span>`).join("");
}

function renderLobby(room: GameRoom) {
  const present = room.present();
  document.querySelectorAll<HTMLElement>(".hero-card").forEach((card) => {
    const hero = Number(card.dataset.hero) as HeroIndex;
    const seat = room.seats[hero];
    const online = present[hero];
    card.classList.toggle("is-online", online);
    card.classList.toggle("is-offline", !!seat && !online);
    const text = online
      ? seat?.rtt != null
        ? `Collegato · ${seat.rtt} ms`
        : "Collegato"
      : seat
        ? "Telefono scollegato, aspetto che rientri"
        : keysMode
          ? "Tastiera pronta, o entra col telefono"
          : "In attesa del telefono";
    (card.querySelector(".status-text") as HTMLElement).textContent = text;
  });

  $<HTMLButtonElement>("#start").disabled = !room.canStart;
  const missing = HEROES.filter((_, i) => !present[i]).map((h) => h.name);
  $("#hint").textContent = room.canStart
    ? "Ci siete tutti e due. Premete «Partiamo» qui o sul telefono."
    : missing.length === 2
      ? "Questo viaggio si fa in due: serve un telefono per Luca e uno per Nicole."
      : `Manca ${missing[0]}.`;
}

function renderGame(room: GameRoom) {
  const present = room.present();
  document.querySelectorAll<HTMLElement>(".tag").forEach((tag) => {
    const hero = Number(tag.dataset.hero) as HeroIndex;
    tag.classList.toggle("is-offline", !present[hero] && !room.keyboard);
  });
  const paused = room.phase === "paused";
  $("#paused").hidden = !paused;
  if (paused) {
    const missing = HEROES.filter((_, i) => !present[i]).map((h) => h.name);
    $("#paused-msg").textContent = `Aspetto il telefono di ${missing.join(" e ")}. Quando rientra si riparte da qui.`;
  }
}

function fatal(msg: string) {
  $("#fatal-msg").textContent = msg;
  $("#fatal").hidden = false;
  $("#retry").onclick = () => location.reload();
}

async function main() {
  if (keysMode) {
    attachKeyboard();
    $("#keys-help").hidden = false;
  }
  gameModule.then((m) => m.warmUp()).catch(() => {});

  let host: Host;
  try {
    host = await openRoom();
  } catch {
    fatal("Non riesco ad aprire la stanza. Controlla la connessione a internet e riprova.");
    return;
  }
  sessionStorage.setItem(SESSION_KEY, host.code);
  await showJoinInfo(host.code);

  const room = new GameRoom(host);
  room.keyboard = keysMode;
  let game: Game | null = null;

  room.onChange(() => {
    if (room.phase === "lobby") renderLobby(room);
    else renderGame(room);
    game?.setPaused(room.phase === "paused");
  });

  room.onStart(async () => {
    $("#lobby").hidden = true;
    $("#loading").hidden = false;
    $("#game").hidden = false; // the renderer needs the real size
    try {
      const { Game } = await gameModule;
      game = await Game.create($("#game"), {
        input: (hero) => (keysMode ? mergeInput(room.input(hero), keyboardInput(hero)) : room.input(hero)),
        look: (hero, dt) => (keysMode ? mergeLook(room.takeLook(hero), keyboardLook(hero, dt)) : room.takeLook(hero)),
        buzz: (hero, ms) => room.buzz(hero, ms),
        hint: (hero, text) => room.hint(hero, text),
      });
    } catch (e) {
      console.error(e);
      fatal("Il gioco non è riuscito a partire su questo browser. Prova con Chrome o Edge aggiornati.");
      return;
    }
    $("#loading").hidden = true;
    $("#place").hidden = false;
    renderGame(room);
    game.start();
    // handy for debugging from the console
    (window as unknown as { tt: Game }).tt = game; // "game" would clash with the #game element
  });

  $("#start").addEventListener("click", () => room.start());
  renderLobby(room);
}

main();
