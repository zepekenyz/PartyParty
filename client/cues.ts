import { useEffect, useRef } from "react";
import { context, isMuted } from "./sound";

// Petits motifs synthétisés : [fréquence, départ, durée, volume, forme].
type Note = [number, number, number, number?, OscillatorType?];
const motifs: Record<string, Note[]> = {
  start: [
    [392, 0, 0.16],
    [523, 0.11, 0.16],
    [659, 0.22, 0.26],
  ],
  vote: [
    [587, 0, 0.12],
    [587, 0.15, 0.12],
    [784, 0.3, 0.3],
  ],
  // Roulement qui s'accélère avant une révélation.
  suspense: Array.from({ length: 13 }, (_, i): Note => {
    const at = 1.5 * Math.sqrt(i / 12);
    return [110 + i * 7, at, 0.09, 0.05 + i * 0.005, "triangle"];
  }),
  trap: [
    [311, 0, 0.2, 0.07, "sawtooth"],
    [277, 0.2, 0.2, 0.07, "sawtooth"],
    [208, 0.4, 0.5, 0.07, "sawtooth"],
  ],
  truth: [
    [523, 0, 0.14],
    [659, 0.1, 0.14],
    [784, 0.2, 0.14],
    [1047, 0.3, 0.55],
  ],
  scores: Array.from({ length: 8 }, (_, i): Note => [
    880 + i * 70,
    0.35 + i * 0.12,
    0.07,
    0.045,
    "triangle",
  ]),
  end: [
    [523, 0, 0.15],
    [523, 0.17, 0.1],
    [523, 0.3, 0.1],
    [698, 0.42, 0.32],
    [587, 0.76, 0.15],
    [698, 0.93, 0.15],
    [880, 1.1, 0.8],
    [523, 1.1, 0.8, 0.05],
  ],
  done: [[988, 0, 0.1, 0.05, "triangle"]],
  tick: [[1250, 0, 0.045, 0.05, "square"]],
  last: [[1600, 0, 0.16, 0.06, "square"]],
};
export function play(name: keyof typeof motifs, delay = 0) {
  const ctx = context();
  if (!ctx || isMuted() || ctx.state !== "running") return;
  for (const [hz, at, length, volume = 0.08, shape = "sine"] of motifs[name]) {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + delay + at;
    osc.type = shape;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }
}

type Scene = {
  kind?: string;
  phase: string;
  step?: string;
  roundId?: string;
  remaining?: number;
  answered?: string[];
  done?: unknown;
  voted?: unknown;
  votes?: number;
  count?: number;
  reveal?: { id: string; truth: boolean };
};
// Le Village, Carton Rouge et Codes Secrets ont déjà leur propre ambiance.
const themed = ["village", "carton-rouge", "codes-secrets"];
const phases: Record<string, string> = {
  question: "start",
  secret: "start",
  write: "start",
  draw: "start",
  describe: "start",
  intro: "start",
  debate: "vote",
  vote: "vote",
  guess: "vote",
  favorite: "vote",
  ballots: "suspense",
  verdict: "suspense",
  reveal: "truth",
  result: "truth",
  winner: "truth",
  compare: "truth",
  clue: "done",
  show: "done",
  scores: "scores",
  ranking: "scores",
  end: "end",
};
export const timed = [
  "question",
  "vote",
  "guess",
  "favorite",
  "clue",
  "debate",
  "write",
  "draw",
  "describe",
  "live",
];
export function useCues(active: boolean, match: Scene | undefined) {
  const previous = useRef<string>("");
  const replies = useRef(0);
  const scene = match
    ? [match.kind, match.phase, match.step ?? match.roundId, match.reveal?.id]
        .filter(Boolean)
        .join("/")
    : "";
  const count = match
    ? (match.answered?.length ?? 0) +
      (Array.isArray(match.done) ? match.done.length : 0) +
      (Array.isArray(match.voted) ? match.voted.length : 0) +
      (match.votes ?? 0) +
      (match.kind === "qui-a-ecrit" ? (match.count ?? 0) : 0)
    : 0;
  const silent = !active || !match || themed.includes(match.kind ?? "");
  useEffect(() => {
    if (!silent && scene !== previous.current) {
      if (match!.reveal && !match!.reveal.truth) play("trap");
      else if (phases[match!.phase]) play(phases[match!.phase]);
    } else if (!silent && count > replies.current) play("done");
    previous.current = scene;
    replies.current = count;
  }, [silent, scene, count]);
  // Codes Secrets annonce le vainqueur 2,4 s après la dernière carte.
  const won =
    active && match?.kind === "codes-secrets" && match.phase === "end";
  useEffect(() => {
    if (won) play("end", 2.4);
  }, [won]);
  useEffect(() => {
    if (silent || !timed.includes(match!.phase) || !match!.remaining) return;
    // Les cinq dernières secondes, recalées à chaque état reçu du serveur.
    const timers = [5, 4, 3, 2, 1]
      .map((s) => [s, match!.remaining! - s * 1000])
      .filter(([, wait]) => wait > 0)
      .map(([s, wait]) =>
        window.setTimeout(() => play(s === 1 ? "last" : "tick"), wait),
      );
    return () => timers.forEach(clearTimeout);
  }, [silent, match]);
}
