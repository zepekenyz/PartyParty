import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EMOTES } from "../games/catalog";
import { timed } from "./cues";

type Send = (type: string, data?: object, quiet?: boolean) => void;
// Réactions envoyées depuis un téléphone, affichées seulement sur le grand écran.
export function EmoteBar({ send }: { send: Send }) {
  const [busy, hold] = useState("");
  useEffect(() => {
    if (!busy) return;
    const t = setTimeout(() => hold(""), 450);
    return () => clearTimeout(t);
  }, [busy]);
  return (
    <div className="fnBar" role="group" aria-label="Réagir sur le grand écran">
      {EMOTES.map((emoji) => (
        <button
          key={emoji}
          disabled={!!busy}
          className={busy === emoji ? "sent" : ""}
          onClick={() => {
            hold(emoji);
            navigator.vibrate?.(20);
            send("emote", { emoji }, true);
          }}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
export type Emote = {
  key: number;
  emoji: string;
  name: string;
  color: string;
  x: number;
};
export function Floating({ list }: { list: Emote[] }) {
  return (
    <div className="fnFloat" aria-hidden>
      {list.map((e) => (
        <div key={e.key} style={{ left: e.x + "%", color: e.color }}>
          {e.emoji}
          <small>{e.name}</small>
        </div>
      ))}
    </div>
  );
}
export function Confetti() {
  const [bits] = useState(() =>
    Array.from({ length: 90 }, (_, i) => ({
      left: Math.random() * 100 + "%",
      background: ["#c0ff38", "#4cecff", "#ff26ae", "#ffbd50", "#b99aff"][
        i % 5
      ],
      animationDelay: Math.random() * 2.4 + "s",
      animationDuration: 2.8 + Math.random() * 2.2 + "s",
    })),
  );
  return (
    <div className="fnConfetti" aria-hidden>
      {bits.map((style, i) => (
        <i key={i} style={style} />
      ))}
    </div>
  );
}
type Scene = {
  kind?: string;
  phase: string;
  step?: string;
  roundId?: string;
  remaining?: number;
};
// Ces jeux ont déjà un grand chrono.
const ownClock = ["village", "carton-rouge", "chrono-folie", "codes-secrets"];
export function TimeBar({ match: m }: { match: Scene }) {
  const bar = useRef<HTMLDivElement>(null),
    total = useRef({ key: "", ms: 0 });
  const key = m.phase + (m.step ?? m.roundId ?? "");
  const left = m.remaining ?? 0;
  const show =
    !ownClock.includes(m.kind ?? "") && timed.includes(m.phase) && left > 0;
  useLayoutEffect(() => {
    if (!show || !bar.current) return;
    if (total.current.key !== key) total.current = { key, ms: left };
    const ratio = Math.min(1, left / total.current.ms);
    const a = bar.current.animate(
      [{ transform: `scaleX(${ratio})` }, { transform: "scaleX(0)" }],
      { duration: left, fill: "forwards" },
    );
    return () => a.cancel();
  }, [m, show, key, left]);
  return show ? <div className="fnTime" ref={bar} /> : null;
}
// Place finale affichée sur chaque téléphone.
export function Rank({
  players,
  id,
}: {
  players: { id: string; total: number }[];
  id: string;
}) {
  const me = players.find((p) => p.id === id);
  if (!me) return null;
  const rank = 1 + players.filter((p) => p.total > me.total).length;
  return (
    <div className="fnRank">
      <span>{["🥇", "🥈", "🥉"][rank - 1] ?? "🎉"}</span>
      {rank === 1 ? "Victoire !" : rank + "e sur " + players.length}
    </div>
  );
}
