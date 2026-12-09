// The HUD over the split-screen, in the style of a co-op adventure:
// a portrait with hearts in each half, button markers floating over the world,
// subtitles, a fading objective, collectible toasts, location titles, and the
// letterbox for cutscenes.

import { HEROES, type HeroIndex } from "../shared/protocol";

export type Speaker = "Ciuffo" | "Luca" | "Nicole" | "Cailleach";

const SPEAKER_COLOR: Record<Speaker, string> = {
  Ciuffo: "#e8b44a",
  Luca: "#6aa8ff",
  Nicole: "#ff7aa2",
  Cailleach: "#9fd8ff",
};

export interface Marker {
  /** px inside that player's half */
  x: number;
  y: number;
  kind: "hold" | "locked";
  progress: number;
}

const HEART_SVG = `<svg viewBox="0 0 32 29" aria-hidden="true"><path d="M16 28 3.2 15.4A8.3 8.3 0 0 1 16 4.9a8.3 8.3 0 0 1 12.8 10.5Z"/></svg>`;

export class Hud {
  private root: HTMLElement;
  private players: HTMLElement[] = [];
  private hearts: HTMLElement[] = [];
  private markers: HTMLElement[] = [];
  private vignettes: HTMLElement[] = [];
  private objective: HTMLElement;
  private objectiveText: HTMLElement;
  private subs: HTMLElement;
  private who: HTMLElement;
  private line: HTMLElement;
  private card: HTMLElement;
  private collect: HTMLElement;
  private location: HTMLElement;
  private letterbox: HTMLElement;
  private skip: HTMLElement;
  private typing = { text: "", shown: 0 };
  private objectiveT = 0;
  private collectT = 0;
  private locationT = 0;

  constructor(container: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "hud";
    const half = (hero: HeroIndex) => `
      <div class="hud-half hud-${hero === 0 ? "left" : "right"}" data-hero="${hero}" style="--c:${HEROES[hero].color}">
        <div class="hud-vignette"></div>
        <div class="hud-marker" hidden>
          <div class="hud-marker-ring"><div class="hud-marker-btn"></div></div>
          <div class="hud-marker-label"></div>
        </div>
        <div class="hud-player">
          <div class="hud-portrait"><span>${HEROES[hero].name[0]}</span></div>
          <div class="hud-player-info">
            <div class="hud-player-name">${HEROES[hero].name}</div>
            <div class="hud-hearts"></div>
          </div>
        </div>
      </div>`;
    this.root.innerHTML = `
      ${half(0)}${half(1)}
      <div class="hud-objective" hidden><span class="hud-objective-kicker">Obiettivo</span><span class="hud-objective-text"></span></div>
      <div class="hud-collect" hidden>
        <div class="hud-collect-card"></div>
        <div class="hud-collect-body"><p class="hud-collect-kicker">Cartolina <span class="hud-collect-count"></span></p><h3></h3><p class="hud-collect-text"></p></div>
      </div>
      <div class="hud-subs" hidden><div class="hud-who"></div><div class="hud-line"></div></div>
      <div class="hud-location" hidden><div class="hud-location-rule"></div><h2></h2><p></p><div class="hud-location-rule"></div></div>
      <div class="hud-letterbox" hidden><div></div><div></div></div>
      <div class="hud-skip" hidden>Premi <b>Salta</b> per saltare</div>
      <div class="hud-card" hidden></div>`;
    container.appendChild(this.root);
    this.root.querySelectorAll<HTMLElement>(".hud-half").forEach((h) => {
      this.players.push(h.querySelector(".hud-player")!);
      this.hearts.push(h.querySelector(".hud-hearts")!);
      this.markers.push(h.querySelector(".hud-marker")!);
      this.vignettes.push(h.querySelector(".hud-vignette")!);
    });
    this.objective = this.root.querySelector(".hud-objective")!;
    this.objectiveText = this.root.querySelector(".hud-objective-text")!;
    this.subs = this.root.querySelector(".hud-subs")!;
    this.who = this.root.querySelector(".hud-who")!;
    this.line = this.root.querySelector(".hud-line")!;
    this.card = this.root.querySelector(".hud-card")!;
    this.collect = this.root.querySelector(".hud-collect")!;
    this.location = this.root.querySelector(".hud-location")!;
    this.letterbox = this.root.querySelector(".hud-letterbox")!;
    this.skip = this.root.querySelector(".hud-skip")!;
  }

  private restart(el: HTMLElement, cls: string) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  setHearts(hero: HeroIndex, n: number, max: number) {
    const el = this.hearts[hero];
    const key = `${n}/${max}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.innerHTML = Array.from({ length: max }, (_, i) => `<span class="heart ${i < n ? "" : "is-empty"}">${HEART_SVG}</span>`).join("");
  }

  /** red flash on that half and a shaken portrait */
  hurt(hero: HeroIndex) {
    this.restart(this.vignettes[hero], "flash");
    this.restart(this.players[hero], "shake");
  }

  setMarker(hero: HeroIndex, m: Marker | null) {
    const el = this.markers[hero];
    el.hidden = !m;
    if (!m) return;
    el.style.transform = `translate(${m.x}px, ${m.y}px)`;
    el.dataset.kind = m.kind;
    el.style.setProperty("--p", String(m.progress));
    const label = m.kind === "locked" ? "Bloccato" : m.progress > 0 ? "Hack…" : "Tieni premuto";
    const lab = el.querySelector(".hud-marker-label")!;
    if (lab.textContent !== label) lab.textContent = label;
  }

  setObjective(text: string | null) {
    if (!text) {
      this.objective.hidden = true;
      return;
    }
    if (this.objectiveText.textContent === text && !this.objective.hidden) return;
    this.objectiveText.textContent = text;
    this.objective.hidden = false;
    this.objective.classList.remove("is-quiet");
    this.restart(this.objective, "in");
    this.objectiveT = 6;
  }

  say(who: Speaker | null, text: string) {
    if (!who) {
      this.subs.hidden = true;
      return;
    }
    this.subs.hidden = false;
    this.who.textContent = who;
    this.who.style.color = SPEAKER_COLOR[who];
    this.typing = { text, shown: 0 };
    this.line.textContent = "";
    this.restart(this.subs, "in");
  }

  showPostcard(title: string, text: string, found: number, total: number) {
    this.collect.querySelector("h3")!.textContent = title;
    this.collect.querySelector(".hud-collect-text")!.textContent = text;
    this.collect.querySelector(".hud-collect-count")!.textContent = `${found}/${total}`;
    this.collect.hidden = false;
    this.restart(this.collect, "in");
    this.collectT = 8;
  }

  /** A big place title, like arriving somewhere new. */
  showLocation(title: string, sub: string) {
    this.location.querySelector("h2")!.textContent = title;
    this.location.querySelector("p")!.textContent = sub;
    this.location.hidden = false;
    this.restart(this.location, "in");
    this.locationT = 4.5;
  }

  /** Letterbox on: the split HUD hides, subtitles stay. */
  setCinema(on: boolean, skippable = false) {
    this.letterbox.hidden = !on;
    this.skip.hidden = !(on && skippable);
    this.root.classList.toggle("is-cinema", on);
    if (on) this.restart(this.letterbox, "in");
  }

  showCard(kicker: string, title: string, sub: string) {
    this.card.hidden = false;
    this.card.innerHTML = `<div class="hud-card-inner"><p class="hud-card-kicker">${kicker}</p><h2>${title}</h2><div class="hud-card-rule"></div><p>${sub}</p></div>`;
  }

  hideCard() {
    this.card.hidden = true;
  }

  update(dt: number) {
    if (this.typing.shown < this.typing.text.length) {
      this.typing.shown = Math.min(this.typing.text.length, this.typing.shown + dt * 55);
      this.line.textContent = this.typing.text.slice(0, Math.floor(this.typing.shown));
    }
    if (this.objectiveT > 0) {
      this.objectiveT -= dt;
      if (this.objectiveT <= 0) this.objective.classList.add("is-quiet");
    }
    if (this.collectT > 0) {
      this.collectT -= dt;
      if (this.collectT <= 0) this.collect.hidden = true;
    }
    if (this.locationT > 0) {
      this.locationT -= dt;
      if (this.locationT <= 0) this.location.hidden = true;
    }
  }
}
