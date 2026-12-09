// On-screen HUD over the split-screen: hearts and a prompt per half, the
// objective, the dialogue banner and the chapter card.

import { HEROES, type HeroIndex } from "../shared/protocol";

export type Speaker = "Hamish" | "Luca" | "Nicole" | "Cailleach";

const SPEAKER_COLOR: Record<Speaker, string> = {
  Hamish: "#e8b44a",
  Luca: "#3f8cff",
  Nicole: "#e0567f",
  Cailleach: "#7fc6ff",
};

export class Hud {
  private root: HTMLElement;
  private hearts: HTMLElement[] = [];
  private prompts: HTMLElement[] = [];
  private objective: HTMLElement;
  private banner: HTMLElement;
  private who: HTMLElement;
  private line: HTMLElement;
  private card: HTMLElement;
  private typing = { text: "", shown: 0 };
  private postcard: HTMLElement;
  private postcardTimer = 0;

  constructor(container: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.innerHTML = `
      <div class="hud-half hud-left"><div class="hud-hearts"></div><div class="hud-prompt" hidden></div></div>
      <div class="hud-half hud-right"><div class="hud-hearts"></div><div class="hud-prompt" hidden></div></div>
      <div class="hud-objective" hidden></div>
      <div class="hud-banner" hidden><div class="hud-who"></div><div class="hud-line"></div></div>
      <div class="hud-postcard" hidden><p class="hud-postcard-kicker">Cartolina trovata</p><h3></h3><p class="hud-postcard-text"></p><p class="hud-postcard-count"></p></div>
      <div class="hud-card" hidden></div>`;
    container.appendChild(this.root);
    this.root.querySelectorAll<HTMLElement>(".hud-hearts").forEach((h) => this.hearts.push(h));
    this.root.querySelectorAll<HTMLElement>(".hud-prompt").forEach((p) => this.prompts.push(p));
    this.objective = this.root.querySelector(".hud-objective")!;
    this.banner = this.root.querySelector(".hud-banner")!;
    this.who = this.root.querySelector(".hud-who")!;
    this.line = this.root.querySelector(".hud-line")!;
    this.card = this.root.querySelector(".hud-card")!;
    this.postcard = this.root.querySelector(".hud-postcard")!;
  }

  /** A found postcard, shown for a few seconds. */
  showPostcard(title: string, text: string, found: number, total: number) {
    this.postcard.querySelector("h3")!.textContent = title;
    this.postcard.querySelector(".hud-postcard-text")!.textContent = text;
    this.postcard.querySelector(".hud-postcard-count")!.textContent = `${found} di ${total}`;
    this.postcard.hidden = false;
    this.postcard.classList.remove("in");
    void this.postcard.offsetWidth;
    this.postcard.classList.add("in");
    this.postcardTimer = 7;
  }

  setHearts(hero: HeroIndex, n: number, max: number) {
    const el = this.hearts[hero];
    const key = `${n}/${max}`;
    if (el.dataset.key === key) return;
    const lost = el.dataset.key && Number(el.dataset.key.split("/")[0]) > n;
    el.dataset.key = key;
    el.innerHTML = Array.from({ length: max }, (_, i) => `<span class="heart ${i < n ? "" : "is-empty"}" style="--c:${HEROES[hero].color}">♥</span>`).join("");
    if (lost) {
      el.classList.remove("shake");
      void el.offsetWidth;
      el.classList.add("shake");
    }
  }

  setPrompt(hero: HeroIndex, text: string | null) {
    const el = this.prompts[hero];
    el.hidden = !text;
    if (text && el.textContent !== text) el.textContent = text;
  }

  setObjective(text: string | null) {
    this.objective.hidden = !text;
    if (text && this.objective.textContent !== text) {
      this.objective.textContent = text;
      this.objective.classList.remove("pop");
      void this.objective.offsetWidth;
      this.objective.classList.add("pop");
    }
  }

  say(who: Speaker | null, text: string) {
    if (!who) {
      this.banner.hidden = true;
      return;
    }
    this.banner.hidden = false;
    this.who.textContent = who;
    this.who.style.color = SPEAKER_COLOR[who];
    this.typing = { text, shown: 0 };
    this.line.textContent = "";
  }

  /** typewriter effect for the dialogue line */
  update(dt: number) {
    if (this.postcardTimer > 0) {
      this.postcardTimer -= dt;
      if (this.postcardTimer <= 0) this.postcard.hidden = true;
    }
    if (this.typing.shown < this.typing.text.length) {
      this.typing.shown = Math.min(this.typing.text.length, this.typing.shown + dt * 55);
      this.line.textContent = this.typing.text.slice(0, Math.floor(this.typing.shown));
    }
  }

  showCard(title: string, sub: string) {
    this.card.hidden = false;
    this.card.innerHTML = `<p class="hud-card-kicker">Capitolo 1</p><h2>${title}</h2><p>${sub}</p>`;
  }
}
