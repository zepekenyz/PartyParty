import { useEffect, useRef } from "react";
import {
  Clock,
  colors,
  type Player,
  type Team,
  type RemoteProps,
} from "../equipes/views";
import { context, isMuted } from "../../client/sound";
export type Match = {
  kind: "chrono-folie";
  phase: string;
  step: string;
  remaining: number;
  round: number;
  turn: number;
  teams: Team[];
  players: Player[];
  team: number;
  speaker?: string;
  word?: string;
  flag?: string;
  interrupted: boolean;
  count: number;
  left: number;
  size: number;
  noises: boolean;
  recap?: string[];
  awards?: string[][];
};
const rules = (m: Match) =>
  [
    [
      "Parle !",
      "Décris sans prononcer le mot ni un mot de la même famille. Impossible de passer.",
      "Pour « vélo », dis « Deux roues et un guidon ».",
    ],
    [
      "Un seul mot !",
      "Un mot d’indice, une seule proposition par carte. Tu peux passer.",
      "Pour « vélo », dis seulement « pédales ».",
    ],
    m.noises
      ? [
          "Bruitages !",
          "Des sons et des onomatopées, aucun vrai mot. Tu peux passer.",
          "Pour « vélo », imite la sonnette. Dring dring !",
        ]
      : [
          "Mime !",
          "Seulement des gestes, aucun son. Tu peux passer.",
          "Pour « vélo », pédale dans le vide.",
        ],
  ][m.round - 1];
const name = (m: Match, id?: string) =>
  m.players.find((x) => x.id === id)?.name;
function Scores({ m }: { m: Match }) {
  const sorted = [...m.teams].sort((a, b) => b.score - a.score);
  return (
    <div className="cfScores">
      {m.phase === "end" && (
        <strong>
          Victoire ·{" "}
          {sorted
            .filter((x) => x.score === sorted[0].score)
            .map((x) => x.name)
            .join(" et ")}
        </strong>
      )}
      {sorted.map((t, i) => (
        <div
          key={m.teams.indexOf(t)}
          style={{
            color: colors[m.teams.indexOf(t)],
            animationDelay: i * 0.15 + "s",
          }}
        >
          {
            ["🥇", "🥈", "🥉", "4e"][
              sorted.findIndex((x) => x.score === t.score)
            ]
          }{" "}
          {t.name} · {t.score} pts
        </div>
      ))}
      {m.awards?.map(([title, x]) => (
        <small key={title}>
          {title} · {x}
        </small>
      ))}
    </div>
  );
}
function Stage({ m, mine = false }: { m: Match; mine?: boolean }) {
  const [rule, desc, example] = rules(m);
  if (m.phase === "intro")
    return (
      <div className="cfIntro" key={m.round}>
        <strong>{rule}</strong>
        <p>{desc}</p>
        <small>{example}</small>
      </div>
    );
  if (["end", "ranking"].includes(m.phase)) return <Scores m={m} />;
  if (m.phase === "waiting") return <p>En attente des joueurs…</p>;
  if (m.phase === "recap")
    return (
      <>
        <strong>
          {m.interrupted
            ? "Tour interrompu"
            : m.left
              ? "Temps écoulé !"
              : "Manche terminée !"}
        </strong>
        <p>
          +{m.count} point{m.count !== 1 ? "s" : ""}
        </p>
        <div
          className={"cfRecap" + ((m.recap?.length ?? 0) > 18 ? " uiMany" : "")}
        >
          {m.recap?.map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      </>
    );
  return (
    <>
      <b style={{ color: colors[m.team] }}>{m.teams[m.team].name}</b>
      {m.phase === "live" ? (
        <>
          <div>
            {name(m, m.speaker)} fait deviner · {rule}
          </div>
          <Clock ms={m.remaining} warn={mine} />
          <div key={m.turn + "-" + m.count} className="cfCount">
            {m.count} trouvée{m.count !== 1 ? "s" : ""} · {m.left} restante
            {m.left !== 1 ? "s" : ""}
          </div>
        </>
      ) : (
        <>
          <p>
            {m.phase === "pause"
              ? "Pause · " + name(m, m.speaker) + " se reconnecte…"
              : m.phase === "fault"
                ? "Faute signalée par " + name(m, m.flag)
                : "Contestation · L’hôte tranche"}
          </p>
          <Clock ms={m.remaining} />
        </>
      )}
    </>
  );
}
export function Board({ m }: { m: Match }) {
  useEffect(() => {
    const ctx = context();
    if (!ctx || isMuted() || m.phase !== "recap") return;
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        t = ctx.currentTime + i * 0.24;
      osc.type = "square";
      osc.frequency.value = i === 2 ? 440 : 660;
      osc.connect(gain).connect(ctx.destination);
      gain.gain.setValueAtTime(0.055, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.start(t);
      osc.stop(t + 0.23);
    }
  }, [m.phase]);
  return (
    <div className="cfBoard">
      <small>CHRONO FOLIE　/　MANCHE {m.round} SUR 3</small>
      <Stage m={m} />
      {["live", "pause", "fault", "judge", "recap"].includes(m.phase) && (
        <div className="cfStrip">
          {m.teams.map((t, i) => (
            <div
              key={i}
              className={i === m.team ? "now" : ""}
              style={{ color: colors[i] }}
            >
              <span>{t.name}</span>
              <strong>{t.score}</strong>
              <small>
                {t.ids
                  .map((id) => m.players.find((p) => p.id === id)?.face)
                  .join(" ")}
              </small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
function useAwake(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | undefined,
      done = false;
    async function get() {
      if (document.hidden || !navigator.wakeLock) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (done) await next.release();
        else lock = next;
      } catch {
        /* Le navigateur peut refuser le verrouillage. */
      }
    }
    get();
    document.addEventListener("visibilitychange", get);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", get);
      void lock?.release();
    };
  }, [active]);
}
export function Remote({ m, id, host, send }: RemoteProps<Match>) {
  const group = m.teams.findIndex((t) => t.ids.includes(id)),
    mine = m.speaker === id,
    active = mine && m.phase === "live",
    x = useRef(0);
  useAwake(active);
  useEffect(() => {
    if (active) navigator.vibrate?.(m.count ? 50 : 120);
  }, [active, m.count, m.turn]);
  const act = (type: string, extra = {}) =>
    send(type, { step: m.step, ...extra });
  return (
    <div className="tmRemote cfRemote">
      <small>
        Manche {m.round}/3 ·{" "}
        {group < 0 ? "Tu joueras à la prochaine manche" : m.teams[group].name}
      </small>
      {group === m.team && !mine && m.phase === "live" && (
        <>
          <strong>Devinez !</strong>
          <p className="cfTodo">Crie tes réponses à voix haute.</p>
        </>
      )}
      {group >= 0 && group !== m.team && m.phase === "live" && (
        <p className="cfTodo">
          Écoute bien : au moindre mot interdit, appuie sur Faute !
        </p>
      )}
      <Stage m={m} mine={mine} />
      {m.word && (
        <div
          className="cfWord"
          key={m.step}
          onPointerDown={(e) => {
            x.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            const d = e.clientX - x.current;
            if (active && Math.abs(d) > 55 && (d > 0 || m.round > 1))
              act(d > 0 ? "found" : "passWord");
          }}
          style={{
            fontSize:
              m.word.length > 23
                ? "1.6em"
                : m.word.length > 12
                  ? "2em"
                  : "2.55em",
          }}
        >
          {m.word}
        </div>
      )}
      {active && (
        <div className="cfButtons">
          <button disabled={m.round === 1} onClick={() => act("passWord")}>
            Passer
          </button>
          <button className="tmYes" onClick={() => act("found")}>
            Trouvé ✓
          </button>
        </div>
      )}
      {group >= 0 && group !== m.team && m.phase === "live" && (
        <button className="tmRed" onClick={() => act("fault")}>
          Faute !
        </button>
      )}
      {mine && m.phase === "fault" && (
        <button onClick={() => act("contest")}>Contester</button>
      )}
      {host && m.phase === "judge" && (
        <>
          <button
            className="tmYes"
            onClick={() => act("judge", { credit: true })}
          >
            Accorder le point
          </button>
          <button onClick={() => act("judge", { credit: false })}>
            Confirmer la faute
          </button>
        </>
      )}
      {host && m.phase === "end" && (
        <>
          <button onClick={() => send("replay", { mix: true })}>
            Rejouer avec de nouvelles cartes
          </button>
          <button onClick={() => send("replay")}>
            Rejouer avec les mêmes équipes
          </button>
          <button onClick={() => send("back")}>Changer de jeu</button>
        </>
      )}
    </div>
  );
}
