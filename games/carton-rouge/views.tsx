import { useTable, useThrow } from "./motion";
import {
  Component,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { defaults, suits } from "./rules";
import "./cards.css";
export type Settings = typeof defaults;
type Send = (type: string, data?: object) => void;
type Card = { key: string; value: string; suit?: string; ok?: boolean };
type Player = {
  name: string;
  id: string;
  face: string;
  color: string;
  count: number;
  score: number;
  draws: number;
  misses: number;
  plus: number;
  penalties: number;
};
export type Match = {
  kind: "carton-rouge";
  phase: string;
  step: string;
  round: number;
  remaining: number;
  goal: number;
  dir: number;
  suit: string;
  top: Card;
  active: string;
  caller?: string;
  debt: number;
  last?: {
    from: string;
    event: string;
    to?: string;
    amount?: number;
    skip?: string;
    exchange?: string;
    rotation?: boolean;
  };
  notice?: string;
  win?: string;
  gain: number;
  players: Player[];
  hand?: Card[];
  swap?: boolean;
  drawn?: boolean;
};
const tint = ["#ff589b", "#4beaff", "#a5ff63", "#ffe24a", "#d5b6ff"];
const glyph = ["♥", "◆", "▲", "●", "✦"];
const idx = (s?: string) => (s ? suits.indexOf(s) : 4);
const style = (obj: Record<string, string | number>) => obj as CSSProperties;
const who = (m: Match, id?: string) => m.players.find((x) => x.id === id);
const direction = (m: Match) => (m.dir === 1 ? "↻" : "↺");
export function Config({ o, send }: { o: Settings; send: Send }) {
  const set = (key: keyof Settings, v: number | boolean) =>
    send("settings", { options: { ...o, [key]: v } });
  return (
    <details className="vConfig">
      <summary>⚙ Réglages de Carton Rouge</summary>
      {(["stack", "until", "swap", "rotate"] as const).map((k, i) => (
        <label key={k}>
          {
            [
              "Cumul des +2 ou des +4",
              "Piocher jusqu’à pouvoir jouer",
              "Échange au 7",
              "Rotation au 0",
            ][i]
          }
          <input
            type="checkbox"
            checked={o[k]}
            onChange={() => set(k, !o[k])}
          />
        </label>
      ))}
      <label>
        Temps par tour
        <select
          value={o.seconds}
          onChange={(e) => set("seconds", +e.target.value)}
        >
          {[20, 30, 45].map((n) => (
            <option key={n} value={n}>
              {n} s
            </option>
          ))}
        </select>
      </label>
      <label>
        Victoire
        <select value={o.goal} onChange={(e) => set("goal", +e.target.value)}>
          {[0, 200, 300, 500].map((n) => (
            <option key={n} value={n}>
              {n ? n + " points" : "Une seule manche"}
            </option>
          ))}
        </select>
      </label>
    </details>
  );
}
function Face({ c }: { c?: Card }) {
  const i = idx(c?.suit),
    v = c?.value;
  return (
    <div
      data-value={v}
      aria-hidden
      className={"crCard " + (!c ? "crBack" : !c.suit ? "crWild" : "")}
      style={style({ "--ink": tint[i] })}
    >
      {c ? (
        <>
          <span>
            {glyph[i]} {v}
          </span>
          <b>
            {v === "Retour"
              ? "↺"
              : v === "Passe"
                ? "⊘"
                : v === "Joker"
                  ? "✦"
                  : v}
          </b>
          <small>
            {c.suit || "Joker"} {glyph[i]}
          </small>
        </>
      ) : (
        <b>ϟ</b>
      )}
    </div>
  );
}
function Clock({ m }: { m: Match }) {
  const [s, set] = useState(0);
  useEffect(() => {
    const end = Date.now() + m.remaining;
    const tick = () => set(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 100);
    return () => clearInterval(t);
  }, [m.step, m.remaining]);
  return <b className="crClock">{s} s</b>;
}
function Summary({ m }: { m: Match }) {
  const sorted = [...m.players].sort(
    (a, b) =>
      b.score - a.score || Number(b.id === m.win) - Number(a.id === m.win),
  );
  return (
    <div className="crResults">
      <strong>
        {m.phase === "end" ? "Victoire" : "Manche " + m.round} ·{" "}
        {who(m, m.win)?.name} +{m.gain}
      </strong>
      {sorted.map((p, i) => (
        <div key={p.id} style={{ animationDelay: i * 0.13 + "s" }}>
          {["🥇", "🥈", "🥉"][i] || i + 1} {p.face} {p.name} · {p.score} pts
        </div>
      ))}
      {m.phase === "end" &&
        (["plus", "draws", "misses"] as const).map((k, i) => {
          const best = Math.max(...sorted.map((p) => p[k]));
          return (
            <small key={k}>
              {
                [
                  "Plus gros cumul de +4",
                  "Victime de la soirée",
                  "Oublieur pro",
                ][i]
              }{" "}
              ·{" "}
              {best
                ? sorted
                    .filter((p) => p[k] === best)
                    .map((p) => p.name)
                    .join(", ") +
                  " (" +
                  best +
                  ")"
                : "Personne"}
            </small>
          );
        })}
    </div>
  );
}
function info(m: Match) {
  if (m.phase === "call")
    return who(m, m.caller)?.name + " doit crier CARTON !";
  if (m.phase === "report") return who(m, m.caller)?.name + " a oublié !";
  return "Au tour de " + who(m, m.active)?.name;
}
export class Board extends Component<{ m: Match; code: string }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return <Table {...this.props} />;
    const { m, code } = this.props;
    return (
      <section role="status">
        <p>
          Carton Rouge · {code} · Manche {m.round}
        </p>
        <h2>{m.win ? "Manche terminée" : info(m)}</h2>
        <h2 style={{ color: tint[idx(m.suit)] }}>
          {m.suit} · {m.top.value} {m.debt > 0 && " · +" + m.debt}
        </h2>
        <p>
          {m.notice} {direction(m)}
        </p>
        {m.players.map((p) => (
          <p key={p.id}>
            {p.face} {p.name} · {p.count} cartes · {p.score} pts
          </p>
        ))}
        <button
          className="secondary"
          onClick={() => this.setState({ failed: false })}
        >
          Rétablir la table
        </button>
      </section>
    );
  }
}
function Table({ m, code }: { m: Match; code: string }) {
  const position = (id?: string) => {
    const angle =
      (m.players.findIndex((p) => p.id === id) / m.players.length) *
        Math.PI *
        2 -
      Math.PI / 2;
    return { x: Math.cos(angle) * 39, y: Math.sin(angle) * 34 };
  };
  const table = useTable(m);
  const [pile, setPile] = useState({ round: m.round, cards: [m.top] });
  if (pile.cards[pile.cards.length - 1]?.key !== m.top.key)
    setPile({
      round: m.round,
      cards:
        pile.round === m.round ? [...pile.cards.slice(-2), m.top] : [m.top],
    });
  return (
    <>
      <div
        ref={table}
        className="crTable"
        style={style({
          "--tone": tint[idx(m.suit)],
        })}
      >
        <div className="crTitle">
          <b>Carton Rouge</b> <span>{code}</span> · Manche {m.round} ·{" "}
          {m.goal ? m.goal + " pts" : "Manche unique"}
        </div>
        <div className="crFelt">
          <div className="crStitch" />
        </div>
        {m.players.map((p) => {
          const { x, y } = position(p.id);
          return (
            <div
              className={"crSeat " + (m.active === p.id ? "crActive" : "")}
              key={p.id}
              style={{ left: 50 + x + "%", top: 50 + y + "%" }}
            >
              <div className="crFan">
                {Array.from({ length: Math.min(10, p.count) }, (_, i) => (
                  <i
                    key={i}
                    style={{
                      transform:
                        "rotate(" +
                        (i - (Math.min(10, p.count) - 1) / 2) * 8 +
                        "deg)",
                    }}
                  >
                    <Face />
                  </i>
                ))}
              </div>
              <b style={{ color: p.color }}>
                {p.face} {p.name}
              </b>
              <small>
                {p.count} carte{p.count !== 1 ? "s" : ""} · {p.score} pts
              </small>
              {m.last?.skip === p.id && <em key={m.last.event}>⊘</em>}
            </div>
          );
        })}
        <div className="crMid">
          <div>
            {info(m)} · <Clock m={m} />
          </div>
          <div className="crCenter">
            <div className="crDeck">
              <Face />
            </div>
            <strong key={m.dir}>{direction(m)}</strong>
            <div className="crPile">
              {pile.cards.map((c, i) => (
                <div
                  key={c.key}
                  className={i === pile.cards.length - 1 ? "crTop" : "crUnder"}
                >
                  <Face c={c} />
                </div>
              ))}
            </div>
          </div>
          <b style={{ color: tint[idx(m.suit)] }}>
            {glyph[idx(m.suit)]} {m.suit}{" "}
            {m.debt > 0 && <span className="crDebt">+{m.debt}</span>}
          </b>
        </div>
        {m.last?.to && (
          <div
            className="crPenalty"
            key={m.last.event}
            style={{
              left: 50 + position(m.last.to).x + "%",
              top: 50 + position(m.last.to).y + "%",
            }}
          >
            +{m.last.amount}
          </div>
        )}
        {(m.notice || m.last?.rotation || m.last?.exchange) && (
          <div key={m.notice || m.top.key} className="crAlert">
            {m.notice ||
              (m.last?.rotation
                ? "Rotation des mains !"
                : "Échange avec " + who(m, m.last?.exchange)?.name)}
          </div>
        )}
      </div>
      {m.win && (
        <div className="crFinish">
          <Summary m={m} />
        </div>
      )}
    </>
  );
}
function Hand({ m, id, send }: { m: Match; id: string; send: Send }) {
  const [selected, select] = useState(""),
    [choice, choose] = useState<Card>();
  const { lift, release } = useThrow();
  const source = useRef<HTMLElement | null>(null);
  const down = useRef({ x: 0, y: 0 }),
    tap = useRef({ key: "", time: 0 });
  const play = (c: Card, extra?: object) => {
    if (!c.ok) return;
    if (!extra && (!c.suit || (m.swap && c.value === "7"))) {
      release();
      choose(c);
      return;
    }
    if (source.current) {
      lift(source.current);
      release(true);
    }
    send("playCard", { key: c.key, step: m.step, ...extra });
    choose(undefined);
  };
  const action = (type: string) => send(type, { step: m.step });
  const mine = m.active === id && m.phase === "turn";
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = scroll.current;
    const legal = row?.querySelector("button.legal");
    if (row && legal)
      row.scrollLeft +=
        legal.getBoundingClientRect().left -
        row.getBoundingClientRect().left -
        row.clientWidth / 2 +
        30;
  }, [m.step, choice]);
  return (
    <>
      <div className="crControls">
        {choice ? (
          <>
            <div
              className="crPicked"
              ref={(el) => {
                if (el) source.current = el.firstElementChild as HTMLElement;
              }}
            >
              <Face c={choice} />
            </div>
            <strong>
              {choice.suit ? "Avec qui échanger ?" : "Choisis la couleur"}
            </strong>
            <div className="crChoices">
              {choice.suit
                ? m.players
                    .filter((p) => p.id !== id)
                    .map((p) => (
                      <button
                        key={p.id}
                        onClick={() => play(choice, { target: p.id })}
                      >
                        {p.face} {p.name} · {p.count}
                      </button>
                    ))
                : suits.map((s, i) => (
                    <button
                      key={s}
                      style={{ background: tint[i], color: "#090716" }}
                      onClick={() => play(choice, { suit: s })}
                    >
                      {glyph[i]} {s}
                    </button>
                  ))}
            </div>
            {choice.suit && (
              <button onClick={() => play(choice, { target: null })}>
                Garder ma main
              </button>
            )}
            <button onClick={() => choose(undefined)}>Annuler</button>
          </>
        ) : m.phase === "call" && id === m.caller ? (
          <button className="crShout" onClick={() => action("carton")}>
            CARTON !
          </button>
        ) : m.phase === "report" && id !== m.caller ? (
          <button className="crShout" onClick={() => action("report")}>
            Balance-le !
          </button>
        ) : mine ? (
          <button className="crDraw" onClick={() => action("draw")}>
            {m.drawn
              ? "Passer"
              : m.debt
                ? "Piocher " + m.debt + " cartes"
                : "Piocher"}
          </button>
        ) : (
          <p>{m.notice || info(m)}</p>
        )}
      </div>
      {!choice && (
        <>
          <small>
            {mine ? "Glisse vers le haut ou touche deux fois" : "Ta main"} ·{" "}
            {m.hand?.length} cartes
          </small>
          <div ref={scroll} className="crScroll">
            <div className="crHand">
              {m.hand?.map((c, i) => {
                const angle = Math.max(
                  -10,
                  Math.min(10, (i - ((m.hand?.length || 1) - 1) / 2) * 3),
                );
                return (
                  <button
                    key={c.key}
                    aria-label={(c.suit || "Joker") + " " + c.value}
                    className={
                      (c.ok ? "legal " : "") +
                      (selected === c.key ? "chosen" : "")
                    }
                    style={style({
                      "--angle": angle + "deg",
                      "--lift": Math.abs(angle) + "px",
                    })}
                    onPointerDown={(e) => {
                      source.current = e.currentTarget
                        .firstElementChild as HTMLElement;
                      down.current = { x: e.clientX, y: e.clientY };
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (
                        !c.ok ||
                        !e.currentTarget.hasPointerCapture(e.pointerId) ||
                        !source.current
                      )
                        return;
                      const dx = e.clientX - down.current.x,
                        dy = down.current.y - e.clientY;
                      if (dy > 7 && dy > Math.abs(dx))
                        lift(source.current, dx, dy);
                    }}
                    onPointerCancel={() => release()}
                    onPointerUp={(e) => {
                      const dx = Math.abs(e.clientX - down.current.x),
                        dy = down.current.y - e.clientY;
                      if (dx > 30 && dx > dy) {
                        release();
                        return;
                      }
                      if (
                        dy > 40 ||
                        (tap.current.key === c.key &&
                          Date.now() - tap.current.time < 550)
                      ) {
                        tap.current.key = "";
                        play(c);
                      } else {
                        release();
                        select(c.key);
                        tap.current = { key: c.key, time: Date.now() };
                      }
                    }}
                    onClick={(e) => {
                      if (e.detail === 0) {
                        source.current = e.currentTarget
                          .firstElementChild as HTMLElement;
                        play(c);
                      }
                    }}
                  >
                    <Face c={c} />
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );
}
export function Remote({
  m,
  id,
  host,
  send,
}: {
  m: Match;
  id: string;
  host: boolean;
  send: Send;
}) {
  const me = who(m, id),
    mine = m.active === id && m.phase === "turn";
  useEffect(() => {
    if (mine) navigator.vibrate?.(65);
  }, [mine, m.round, m.top.key]);
  useEffect(() => {
    if (me?.penalties) navigator.vibrate?.([90, 60, 90]);
  }, [me?.penalties]);
  return (
    <div className="crRemote">
      {m.win ? (
        <>
          <Summary m={m} />
          {host && m.phase === "end" && (
            <>
              <button className="crDraw" onClick={() => send("replay")}>
                Rejouer
              </button>
              <button onClick={() => send("back")}>Retour au lobby</button>
            </>
          )}
        </>
      ) : !m.hand ? (
        <p>Tu joueras à la prochaine partie.</p>
      ) : (
        <>
          <div className="crStatus">
            <Face c={m.top} />
            <div>
              <b>{mine ? "À toi !" : info(m)}</b>
              <br />
              <span style={{ color: tint[idx(m.suit)] }}>
                {direction(m)} {glyph[idx(m.suit)]} {m.suit}
              </span>{" "}
              · <Clock m={m} />
              {m.debt > 0 && <strong> Cumul +{m.debt}</strong>}
            </div>
          </div>
          <small>
            {m.players.map((x) => x.name + " · " + x.count).join("　")}
          </small>
          <Hand key={m.step} m={m} id={id} send={send} />
        </>
      )}
    </div>
  );
}
