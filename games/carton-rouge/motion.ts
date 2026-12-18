import { useLayoutEffect, useRef } from "react";
import { context, isMuted } from "../../client/sound";
import type { Match } from "./views";

const motion = () =>
  typeof Element.prototype.animate === "function" &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;
function center(el: HTMLElement) {
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
// Une copie hors du conteneur défilant suit le doigt, même au-delà de la main.
function copy(el: HTMLElement) {
  const card = el.cloneNode(true) as HTMLElement;
  const { x, y } = center(el);
  card.classList.add("crTransit");
  card.style.setProperty("--cw", el.offsetWidth + "px");
  card.style.left = x - el.offsetWidth / 2 + "px";
  card.style.top = y - el.offsetHeight / 2 + "px";
  document.body.appendChild(card);
  return card;
}
export function useThrow() {
  const held = useRef<{ el: HTMLElement; card: HTMLElement } | null>(null);
  function release(send = false) {
    const item = held.current;
    if (!item) return;
    held.current = null;
    const { card, el } = item;
    el.closest(".crRemote")?.removeAttribute("data-lift");
    const box = card.getBoundingClientRect();
    const finish = () => {
      el.style.opacity = "";
      card.remove();
    };
    const flight = card.animate(
      [
        { transform: card.style.transform || "none" },
        {
          transform: send
            ? "translate(" +
              (innerWidth / 2 - parseFloat(card.style.left) - box.width / 2) +
              "px," +
              (-innerHeight - 180) +
              "px) rotate(14deg) scale(.8)"
            : "none",
        },
      ],
      {
        duration: send ? 275 : 160,
        easing: send ? "cubic-bezier(.36,0,.75,.4)" : "ease-out",
        fill: "forwards",
      },
    );
    flight.onfinish = flight.oncancel = finish;
  }
  useLayoutEffect(
    () => () => {
      const item = held.current;
      if (item) {
        item.el.closest(".crRemote")?.removeAttribute("data-lift");
        item.el.style.opacity = "";
        item.card.remove();
        held.current = null;
      }
    },
    [],
  );
  function lift(el: HTMLElement, dx = 0, dy = 0) {
    if (!motion()) return;
    if (held.current && dx === 0 && dy === 0) return;
    el.closest(".crRemote")?.setAttribute(
      "data-lift",
      dy > 40 ? "ready" : "hold",
    );
    if (!held.current) {
      held.current = { el, card: copy(el) };
      el.style.opacity = ".14";
    }
    held.current.card.style.transform =
      "translate(" +
      dx +
      "px," +
      (-dy - 14) +
      "px) rotate(" +
      Math.max(-15, Math.min(15, dx * 0.15)) +
      "deg) scale(1.12)";
  }
  return { lift, release };
}

// Bruit bref de papier filtré, sur le même circuit que le son du plateau.
function rustle(hit = false) {
  const ctx = context();
  if (!ctx || isMuted() || ctx.state !== "running") return;
  const len = hit ? 0.095 : 0.15,
    now = ctx.currentTime;
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  src.buffer = ctx.createBuffer(
    1,
    Math.floor(ctx.sampleRate * len),
    ctx.sampleRate,
  );
  const data = src.buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  filter.type = "bandpass";
  filter.frequency.value = hit ? 380 : 3200;
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(
    hit ? 0.38 : 0.085,
    now + (hit ? 0.004 : 0.04),
  );
  gain.gain.exponentialRampToValueAtTime(0.001, now + len);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
}
export function useTable(m: Match) {
  const table = useRef<HTMLDivElement>(null);
  const previous = useRef<Match | undefined>(undefined);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = m;
    const el = table.current;
    if (!el || !motion()) return;
    const deck = el.querySelector<HTMLElement>(".crDeck .crCard")!;
    const seats = el.querySelectorAll<HTMLElement>(".crFan");
    const target = (id: string) =>
      seats[m.players.findIndex((x) => x.id === id)];
    const deal =
      (!old || old.round !== m.round) &&
      m.players.every((p) => p.count === 7) &&
      !m.last;
    const played =
      old && old.round === m.round && old.top.key !== m.top.key && m.last;
    // Les points de départ et d’arrivée sont mesurés après la mise en page de la TV.
    if (played && target(played.from)) {
      const top = el.querySelector<HTMLElement>(".crTop")!;
      const start = center(target(played.from)),
        end = center(top);
      const x = start.x - end.x,
        y = start.y - end.y,
        sign = x > 0 ? 1 : -1;
      const tilt = (m.top.key.charCodeAt(0) % 11) - 5;
      const line = (t: number) => "translate(" + x * t + "px," + y * t + "px) ";
      const final = "rotate(" + tilt + "deg)";
      top.style.transform = final;
      top.animate(
        [
          {
            transform: line(1) + "rotate(" + sign * 34 + "deg) scale(.29)",
            opacity: 0.4,
          },
          {
            transform:
              line(0.78) +
              " translateY(-4vh) rotate(" +
              sign * 22 +
              "deg) scale(.9)",
            opacity: 1,
            offset: 0.24,
          },
          {
            transform:
              line(0.35) +
              " translateY(-6vh) rotate(" +
              sign * 9 +
              "deg) scale(1.2)",
            offset: 0.55,
          },
          {
            transform:
              line(-0.025) + " rotate(" + (tilt - sign * 3) + "deg) scale(.99)",
            offset: 0.88,
          },
          { transform: final },
        ],
        { duration: 570, easing: "ease-in-out" },
      );
      top.animate(
        [
          { filter: "drop-shadow(0 4px 3px #0006)" },
          { filter: "drop-shadow(0 36px 15px #0009)" },
          { filter: "drop-shadow(0 4px 3px #0006)" },
        ],
        570,
      );
      el.querySelector(".crPile")?.animate(
        [
          { boxShadow: "0 0 0 0 var(--tone)" },
          { boxShadow: "0 0 24px 24px transparent" },
        ],
        { delay: 475, duration: 390 },
      );
      rustle();
      window.setTimeout(() => {
        if (el.isConnected) rustle(true);
      }, 480);
    }
    m.players.forEach((p, i) => {
      const count = deal
        ? 7
        : old && old.round === m.round
          ? p.draws - (old.players.find((x) => x.id === p.id)?.draws ?? p.draws)
          : 0;
      if (count <= 0) return;
      const a = center(deck),
        b = center(seats[i]);
      for (let j = 0; j < Math.min(count, 12); j++) {
        const card = copy(deck);
        window.setTimeout(() => card.remove(), 3500);
        const delay = deal
          ? (j * m.players.length + i) * Math.min(50, 165 / m.players.length)
          : (played ? 520 : 0) + j * 70;
        card.style.visibility = "hidden";
        const animation = card.animate(
          [
            { visibility: "visible", transform: "scale(.96)" },
            {
              visibility: "visible",
              transform:
                "translate(" +
                (b.x - a.x) +
                "px," +
                (b.y - a.y) +
                "px) scale(.24) rotate(" +
                (i % 2 ? 1 : -1) * 36 +
                "deg)",
            },
          ],
          { delay, duration: deal ? 275 : 390, easing: "ease-in-out" },
        );
        animation.onfinish = animation.oncancel = () => card.remove();
      }
      if (deal)
        Array.from(seats[i].children).forEach((back, j) =>
          back.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 80,
            delay:
              260 +
              (j * m.players.length + i) * Math.min(50, 165 / m.players.length),
            fill: "backwards",
          }),
        );
      else
        seats[i].animate([{ scale: "1" }, { scale: "1.18" }, { scale: "1" }], {
          duration: 290,
          delay: played ? 840 : 320,
        });
    });
  }, [m]);
  return table;
}
