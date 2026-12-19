import { useEffect, useRef, useState } from "react";
import {
  Clock,
  colors,
  type Player,
  type Team,
  type RemoteProps,
} from "../equipes/views";
import { context, isMuted } from "../../client/sound";
type Hint = { text: string; number: number | string; team: number };
export type Match = {
  kind: "codes-secrets";
  phase: string;
  step: string;
  remaining: number;
  turn: number;
  teams: Team[];
  players: Player[];
  team: number;
  spies: string[];
  clue: Hint | null;
  allowed: number | null;
  history: Hint[];
  last?: { type: number; i: number; turn: number; team: number };
  win: number | null;
  manual: boolean;
  proposals: [string, number][];
  ends: string[];
  agents: string[];
  online: string[];
  missing: string[];
  retired: string[];
  grid: { word: string; type?: number; shown: boolean }[];
};
const player = (m: Match, id: string) => m.players.find((x) => x.id === id);
const side = (m: Match, id: string) =>
  m.teams.findIndex((x) => x.ids.includes(id));
const label = (h: Hint) => h.text + " · " + h.number;
function Grid({
  m,
  secret,
  choose,
}: {
  m: Match;
  secret?: boolean;
  choose?: (i: number) => void;
}) {
  return (
    <div className="csGrid">
      {m.grid.map(({ word, type, shown }, i) => {
        const show = shown || secret || m.phase === "end",
          avatars = m.proposals
            .filter(([, k]) => k === i)
            .map(([id]) => player(m, id)?.face);
        return (
          <button
            key={word}
            disabled={!choose || shown}
            onClick={() => choose?.(i)}
            className={
              "csCell " + (show ? "cs" + type : "") + (shown ? " opened" : "")
            }
            style={{
              animationDelay:
                m.phase === "end" && !shown ? i * 0.08 + "s" : "0s",
            }}
          >
            <span
              style={{
                fontSize: "min(1em," + Math.min(1, 7.1 / word.length) + "em)",
              }}
            >
              {word}
            </span>
            {show && <i>{["◆", "●", "🚶", "💣"][type!]}</i>}
            {!!avatars.length && <em>{avatars.join("")}</em>}
          </button>
        );
      })}
    </div>
  );
}
function Status({ m }: { m: Match }) {
  return (
    <>
      <div className="csScore">
        {m.teams.map((t, i) => (
          <b key={t.name} style={{ color: colors[i] }}>
            {i === 0 ? "◆" : "●"} {t.name} · {t.score}
          </b>
        ))}
        {m.remaining > 0 && <Clock ms={m.remaining} />}
      </div>
      {m.phase === "end" ? (
        <strong className="csWinner" style={{ color: colors[m.win!] }}>
          Victoire · Équipe {m.teams[m.win!].name}
        </strong>
      ) : (
        <strong style={{ color: colors[m.team] }}>
          {m.missing.length
            ? "Pause · espion absent"
            : m.teams[m.team].name +
              " · " +
              (m.clue ? label(m.clue) : "L’espion cherche un indice…")}
        </strong>
      )}
    </>
  );
}
export function Board({ m }: { m: Match }) {
  const last = m.last,
    explosion = last?.type === 3,
    alarm = last && last.type < 2 && last.type !== last.team;
  useEffect(() => {
    const ctx = context();
    if (!ctx || isMuted() || (!explosion && !alarm)) return;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      now = ctx.currentTime;
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(explosion ? 180 : 750, now);
    osc.frequency.exponentialRampToValueAtTime(
      explosion ? 30 : 300,
      now + 0.65,
    );
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(now + 0.71);
  }, [last?.i]);
  return (
    <div className="csBoard">
      <div className="csRadar" />
      <div>
        <Status m={m} />
        <Grid m={m} />
      </div>
      <div className="csLog">
        <b>CODES SECRETS</b>
        <small>Mission {m.turn}</small>
        {m.teams.map((t, i) => (
          <div key={i}>
            <strong style={{ color: colors[i] }}>{t.name}</strong>
            <ul>
              {t.ids
                .filter((id) => !m.retired.includes(id))
                .map((id) => (
                  <li
                    key={id}
                    style={{ opacity: m.online.includes(id) ? 1 : 0.45 }}
                  >
                    {player(m, id)?.face} {player(m, id)?.name}
                    {m.spies.includes(id) && <em>Espion</em>}
                  </li>
                ))}
            </ul>
            {m.history
              .filter((h) => h.team === i)
              .slice(-3)
              .map((h, k) => (
                <div key={k}>{label(h)}</div>
              ))}
          </div>
        ))}
      </div>
      {(explosion || alarm) && (
        <div className={"csBlast " + (explosion ? "boom" : "")} key={last?.i}>
          {explosion ? "💥 BOMBE" : "⚠ Carte adverse"}
        </div>
      )}
    </div>
  );
}
export function Remote({ m, id, send, host }: RemoteProps<Match>) {
  const group = side(m, id),
    spy = m.spies.includes(id),
    active = m.team === group,
    agent = m.agents.includes(id) && m.phase === "guess",
    selected = m.proposals.find(([x]) => x === id)?.[1];
  const [held, show] = useState(false),
    [word, type] = useState(""),
    [number, setNumber] = useState("1");
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => {
    clearTimeout(timer.current);
    show(false);
  };
  useEffect(() => {
    if (active && ["clue", "guess"].includes(m.phase)) navigator.vibrate?.(70);
    if (m.phase === "guess") type("");
  }, [m.turn, m.phase, active]);
  useEffect(() => {
    document.addEventListener("visibilitychange", cancel);
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", cancel);
    };
  }, [m.step, selected]);
  // Une consigne claire pour chaque rôle, à chaque moment.
  const todo = !["clue", "guess"].includes(m.phase)
    ? ""
    : !active
      ? "L’autre équipe joue. Écoute bien son indice !"
      : m.phase === "clue"
        ? spy
          ? "Révèle la grille, puis donne un mot et le nombre de cartes visées."
          : "Ton espion cherche un indice…"
        : agent
          ? "Touche le mot auquel ton espion pense." +
            (m.manual ? "" : " La majorité l’emporte.")
          : "";
  const act = (type: string, data = {}) =>
    send(type, { step: m.step, ...data });
  return (
    <div className="tmRemote csRemote">
      <small>
        {m.teams[group]?.name} ·{" "}
        {spy ? "Espion" : m.retired.includes(id) ? "Spectateur" : "Agent"} ·{" "}
        {m.phase === "guess"
          ? (m.allowed ?? "∞") + " choix restants"
          : "Mission " + m.turn}
      </small>
      <Status m={m} />
      {todo && <p className="csTodo">{todo}</p>}
      <Grid
        m={m}
        secret={held && spy}
        choose={agent ? (i) => act("propose", { i }) : undefined}
      />
      {spy && m.phase !== "end" && (
        <button
          className="csHold"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            show(true);
          }}
          onPointerCancel={cancel}
          onPointerUp={cancel}
          onLostPointerCapture={cancel}
          onContextMenu={(e) => e.preventDefault()}
          onBlur={cancel}
        >
          Révéler la grille · maintenir
        </button>
      )}
      {spy && active && m.phase === "clue" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act("hint", {
              text: word,
              number: number === "∞" ? number : +number,
            });
          }}
        >
          <input
            required
            value={word}
            maxLength={28}
            onChange={(e) => type(e.target.value)}
            placeholder="Ton indice"
            autoComplete="off"
          />
          <select
            aria-label="Nombre"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          >
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, "∞"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <button className="tmYes">Envoyer</button>
        </form>
      )}
      {spy && active && m.phase === "guess" && <p>Ne réagis pas ! 🤐</p>}
      {m.phase === "guess" && m.agents.length === 0 && (
        <small>
          En attente d’un agent de l’équipe {m.teams[m.team].name}. Un nouveau
          joueur peut rejoindre la salle.
        </small>
      )}
      {agent && (
        <>
          {m.manual && (
            <button
              className="csHold tmYes"
              disabled={selected === undefined}
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                act("hold");
                timer.current = window.setTimeout(() => act("confirm"), 850);
              }}
              onLostPointerCapture={cancel}
              onPointerUp={cancel}
              onPointerCancel={cancel}
            >
              Valider · maintenir
            </button>
          )}
          <button onClick={() => act("endTurn")}>
            {m.ends.includes(id) ? "Annuler" : "Fin du tour"} · {m.ends.length}/
            {Math.floor(m.agents.length / 2) + 1}
          </button>
        </>
      )}
      {host &&
        m.phase === "replace" &&
        m.missing.map((x) => (
          <div key={x}>
            Remplacer {player(m, x)?.name}
            {m.teams[side(m, x)].ids
              .filter(
                (y) =>
                  m.online.includes(y) &&
                  !m.spies.includes(y) &&
                  !m.retired.includes(y),
              )
              .map((y) => (
                <button
                  key={y}
                  onClick={() => act("replaceSpy", { target: y })}
                >
                  {player(m, y)?.name}
                </button>
              ))}
          </div>
        ))}
      {host &&
        (m.phase === "replace" ||
          (m.phase === "guess" && !m.agents.length)) && (
          <button onClick={() => send("back")}>Changer de jeu</button>
        )}{" "}
      {host && m.phase === "end" && (
        <>
          <button className="tmYes" onClick={() => send("replay")}>
            Rejouer
          </button>
          <button onClick={() => send("back")}>Changer de jeu</button>
        </>
      )}
    </div>
  );
}
