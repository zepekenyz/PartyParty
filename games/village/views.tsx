import { useEffect, useState } from "react";
import { names, composition, defaults, deck } from "./rules";
import { context } from "../../client/sound";
import "./village.css";
type Role = keyof typeof names;
type Player = {
  name: string;
  id: string;
  color: string;
  face: string;
  dead: boolean;
  role?: Role;
};
type Send = (type: string, data?: object) => void;
export type Settings = typeof defaults;
export type Match = {
  kind: "village";
  phase: string;
  step: string;
  line: string;
  night: number;
  remaining: number;
  voice: boolean;
  players: Player[];
  fallen: { id: string; reason: string }[];
  role?: Role;
  partner?: string;
  pack?: string[];
  chat?: { id: string; text: string }[];
  choices?: string[][];
  vision?: { name: string; role: Role };
  potions?: { saved: boolean; life: boolean; poison: boolean; victim?: string };
  voted?: string[];
  targets?: string[];
  ballots?: string[][];
  history?: string[];
  shoot?: boolean;
  done?: boolean;
};
const icons = {
  wolf: "🐺",
  witch: "⚗️",
  seer: "🔮",
  cupid: "🏹",
  hunter: "🎯",
  villager: "🕯️",
};
const tips = {
  wolf: "Décide avec ta meute qui dévorer. Atteignez la moitié des survivants.",
  witch:
    "Une vie à sauver, une mort à donner. Chaque potion ne sert qu’une fois.",
  seer: "Chaque nuit, découvre le rôle d’une personne.",
  cupid: "La première nuit, lie deux destins. Si l’un meurt, l’autre aussi.",
  hunter: "À ta mort, tu as 20 secondes pour emmener quelqu’un avec toi.",
  villager: "Observe les réactions, discute et élimine les loups.",
};
export function Config({
  options,
  n,
  send,
}: {
  options: Settings;
  n: number;
  send: Send;
}) {
  const o = composition(n, options),
    cards = deck(n, o);
  const change = (v: Partial<Settings>) =>
    send("settings", { options: { ...o, ...v } });
  return (
    <details className="vConfig">
      <summary>⚙ Réglages du Village · {n} joueurs</summary>
      <label>
        Étape de nuit
        <select
          value={o.night}
          onChange={(e) => change({ night: +e.target.value })}
        >
          {[15, 20, 30, 45, 60].map((x) => (
            <option key={x} value={x}>
              {x} s
            </option>
          ))}
        </select>
      </label>
      <label>
        Débat
        <select
          value={o.day}
          onChange={(e) => change({ day: +e.target.value })}
        >
          {[1, 2, 3, 4, 5].map((x) => (
            <option key={x} value={x}>
              {x} min
            </option>
          ))}
        </select>
      </label>
      {(["voice", "ghosts", "custom"] as const).map((k, i) => (
        <label key={k}>
          {
            [
              "Narration vocale",
              "Les morts voient tous les rôles",
              "Personnaliser les rôles",
            ][i]
          }
          <input
            type="checkbox"
            checked={o[k]}
            onChange={() => change({ [k]: !o[k] })}
          />
        </label>
      ))}
      {o.custom && (
        <>
          <label>
            Loups
            <select
              value={o.wolves}
              onChange={(e) => change({ wolves: +e.target.value })}
            >
              {[1, 2, 3, 4, 5, 6].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {(["seer", "witch", "hunter", "cupid"] as const).map((k) => (
            <label key={k}>
              {names[k]}
              <input
                type="checkbox"
                checked={o[k]}
                onChange={() => change({ [k]: !o[k] })}
              />
            </label>
          ))}
        </>
      )}
      <p>{cards.map((k) => icons[k as Role]).join(" ")}</p>
      {n >= 5 && (cards.length > n || o.wolves * 3 > n || o.wolves * 6 < n) && (
        <strong>
          ⚠{" "}
          {cards.length > n
            ? "Trop de rôles pour les joueurs présents."
            : "Cette meute risque de déséquilibrer la partie."}
        </strong>
      )}
    </details>
  );
}
const dark = (m: Match) =>
  ["dusk", "cupid", "seer", "wolf", "witch"].includes(m.phase);
function Clock({ m }: { m: Match }) {
  const [s, set] = useState(Math.ceil(m.remaining / 1000));
  useEffect(() => {
    const end = Date.now() + m.remaining;
    const update = () => set(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    update();
    const t = setInterval(update, 250);
    return () => clearInterval(t);
  }, [m.remaining, m.step]);
  return (
    <b className="vClock">
      {m.phase === "deal" ? "Distribution" : dark(m) ? "Nuit" : "Jour"}{" "}
      {m.night || ""} · {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </b>
  );
}
function useAtmosphere(m: Match, mute: boolean) {
  useEffect(() => {
    if (mute || !m.voice || !window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(m.line);
    u.lang = "fr-FR";
    u.rate = 0.9;
    speechSynthesis.speak(u);
    return () => speechSynthesis.cancel();
  }, [m.step, mute]);
  const night = dark(m);
  useEffect(() => {
    const ctx = context();
    if (!ctx || mute) return;
    if (night) {
      const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++)
        data[i] = Math.random() * 0.25 - 0.125;
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      src.buffer = noise;
      src.loop = true;
      filter.frequency.value = 400;
      src.connect(filter).connect(ctx.destination);
      src.start();
      return () => src.stop();
    }
    const t = setInterval(() => {
      const osc = ctx.createOscillator(),
        gain = ctx.createGain(),
        now = ctx.currentTime;
      osc.frequency.setValueAtTime(1300 + Math.random() * 600, now);
      osc.frequency.linearRampToValueAtTime(2600, now + 0.13);
      gain.gain.setValueAtTime(0.012, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(now + 0.25);
    }, 6200);
    return () => clearInterval(t);
  }, [night, mute]);
}
function Roster({ m }: { m: Match }) {
  return (
    <div className="vRoster">
      {m.players.map((p, i) => {
        const death = m.fallen.find((x) => x.id === p.id);
        return (
          <div
            className={death ? "fell" : p.dead ? "gone" : ""}
            key={p.id}
            style={{
              animationDelay: m.phase === "final" ? i * 0.65 + "s" : "0s",
            }}
          >
            <b style={{ color: p.color }}>
              {p.face} {p.name}
            </b>
            {p.role && (
              <small>
                {icons[p.role]} {names[p.role]} {death?.reason}
              </small>
            )}
            {m.voted?.includes(p.id) && <small>✓ A voté</small>}
            {m.ballots?.map(([id, to], j) => {
              const voter = m.players.find((x) => x.id === id)!;
              return (
                to === p.id && (
                  <span key={id} style={{ animationDelay: j * 0.4 + "s" }}>
                    {voter.face} {voter.name}
                  </span>
                )
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
export function Board({
  match: m,
  mute,
  code,
}: {
  match: Match;
  mute: boolean;
  code: string;
}) {
  useAtmosphere(m, mute);
  return (
    <div className={"vBoard " + (dark(m) ? "vNight" : "")}>
      <div className="vScene">
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 260"
          preserveAspectRatio="none"
        >
          <path
            fill="#16182f"
            d="M0 64 105 85 213 157 437 128 582 184 720 137 947 172 1200 0V260H0Z"
          />
          {Array.from({ length: 56 }, (_, i) => (
            <path
              key={i}
              fill="#0d1329"
              transform={
                "translate(" +
                i * 22 +
                " " +
                (100 + Math.sin(i * 0.8) * 25 + 60 * Math.sin(i / 17)) +
                ")"
              }
              d="M0 0 -18 50 -11 46 -29 87 -19 82 -40 165 40 165 20 82 30 87 11 46 18 50Z"
            />
          ))}
          {[30, 124, 235, 345, 439, 565, 669, 780, 915, 1044, 1152].map(
            (x, i) => (
              <g
                key={x}
                transform={
                  "translate(" + x + " " + (158 + Math.sin(i * 2) * 22) + ")"
                }
              >
                <path
                  fill="#080b1a"
                  d="M-46 160V42H-56L0 0 24 18V4H34V26L56 42H46V160Z"
                />
                <path
                  stroke="#ecaa89"
                  strokeWidth="8"
                  d="M-24 55v12m16-12v12m29-12v12"
                />
              </g>
            ),
          )}
          <path fill="#050713" d="M0 198Q280 230 533 210T1200 192V260H0Z" />
        </svg>
      </div>
      <div className="vOver">
        LE VILLAGE · {code} {m.remaining > 0 && <Clock m={m} />}
      </div>
      <h2 key={m.step}>{m.line}</h2>
      <Roster key={"roster-" + m.step} m={m} />
      {m.history && (
        <div className="vHistory">
          {m.history.map((s, i) => (
            <div key={i}>{s}</div>
          ))}
        </div>
      )}
    </div>
  );
}
function Actions({ m, id, send }: { m: Match; id: string; send: Send }) {
  const [first, pick] = useState(""),
    [save, setSave] = useState<boolean>(),
    [msg, type] = useState("");
  const active = m.role === m.phase;
  const name = (id?: string) => m.players.find((x) => x.id === id)?.name;
  const brew = (target: string | null) =>
    send("brew", { step: m.step, save: !!save, target });
  const potion = m.potions;
  const link = active && m.phase === "cupid";
  return (
    <>
      {m.chat && (
        <div className="vChat">
          <div>
            {m.chat.slice(-6).map((x, i) => (
              <div key={i}>
                {name(x.id)} · {x.text}
              </div>
            ))}
            {m.choices?.map(([x, y]) => (
              <div key={x}>
                {name(x)} → {name(y)}
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send("chat", { step: m.step, text: msg });
              type("");
            }}
          >
            <input
              aria-label="Message privé"
              maxLength={100}
              value={msg}
              onChange={(e) => type(e.target.value)}
              placeholder="Parler à la meute…"
            />
            <button>Envoyer</button>
          </form>
        </div>
      )}
      {m.done ? (
        <p>
          Choix enregistré.{" "}
          {m.vision && active && m.vision.name + " · " + names[m.vision.role]}
        </p>
      ) : potion && potion.life && potion.victim && save === undefined ? (
        <>
          <p>Les loups visent {name(potion.victim)}.</p>
          <button onClick={() => send("save", { step: m.step })}>
            Utiliser la potion de vie
          </button>
          <button onClick={() => setSave(false)}>Garder la potion</button>
        </>
      ) : (
        <>
          {potion && (
            <>
              <p>
                {potion.victim
                  ? "Cible des loups · " + name(potion.victim)
                  : "Les loups n’ont choisi personne."}{" "}
                {potion.saved && "Victime sauvée."}{" "}
                {potion.poison
                  ? "Qui empoisonner ?"
                  : "Potion de mort épuisée."}
              </p>
              <button onClick={() => brew(null)}>Confirmer sans poison</button>
            </>
          )}
          {!potion && (
            <p>
              {m.shoot
                ? "Qui emmènes-tu avec toi ?"
                : m.targets
                  ? "Vote pour éliminer un suspect."
                  : !active
                    ? "Qui trouves-tu le plus suspect ? (Sans effet)"
                    : link
                      ? first
                        ? name(first) + " et qui ?"
                        : "Choisis le premier amoureux."
                      : m.chat
                        ? "Choisis une victime."
                        : "Quel rôle veux-tu découvrir ?"}
            </p>
          )}
          {(!potion || potion.poison) && (
            <div className="vTargets">
              {m.players
                .filter(
                  (p) =>
                    !p.dead &&
                    (link || p.id !== id) &&
                    (!m.targets || m.targets.includes(p.id)) &&
                    (!m.chat || !m.pack?.includes(p.id)),
                )
                .map((p) => (
                  <button
                    key={p.id}
                    aria-pressed={p.id === first}
                    onClick={() => {
                      if (link && (!first || p.id === first))
                        pick(first ? "" : p.id);
                      else if (potion) brew(p.id);
                      else
                        send("pick", {
                          step: m.step,
                          target: p.id,
                          other: first,
                        });
                    }}
                  >
                    {p.face} {p.name}
                  </button>
                ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
export function Remote({
  match: m,
  id,
  host,
  send,
}: {
  match: Match;
  id: string;
  host: boolean;
  send: Send;
}) {
  const me = m.players.find((p) => p.id === id),
    role = m.role;
  const [show, reveal] = useState(false),
    [seen, read] = useState(false);
  useEffect(() => {
    if ((!me?.dead && role === m.phase) || m.shoot) navigator.vibrate?.(45);
    reveal(false);
  }, [m.step]);
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => reveal(false), 5000);
    const hide = () => reveal(false);
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [show]);
  const end = m.phase === "end";
  return (
    <div className={"vRemote " + (dark(m) ? "vNight" : "")}>
      {m.remaining > 0 && <Clock m={m} />}
      <strong>{m.line}</strong>
      {!role || !me ? (
        <p>Tu joueras à la prochaine partie.</p>
      ) : (
        <>
          {me.dead && <b>Tu es mort 💀</b>}
          {m.partner && (
            <small>
              ♥ Ton amour · {m.partner} · Vos destins sont liés. En camps
              opposés, restez seuls en vie pour gagner.
            </small>
          )}
          {!end && (
            <button
              className="vSecret"
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                if (!seen) {
                  read(true);
                  reveal(true);
                }
              }}
              onPointerDown={(e) => {
                if (seen) {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  reveal(true);
                }
              }}
              onLostPointerCapture={() => reveal(false)}
              onPointerUp={() => {
                if (seen) reveal(false);
              }}
              onKeyDown={(e) => {
                if (e.key === " ") reveal(true);
              }}
              onKeyUp={() => reveal(false)}
            >
              {show ? (
                <>
                  <em>{icons[role]}</em>
                  {names[role]}
                  <small>{tips[role]}</small>
                  {m.vision && (
                    <small>
                      Vision de la nuit · {m.vision.name} · {names[m.vision.role]}
                    </small>
                  )}
                  {m.pack && (
                    <small>
                      Meute ·{" "}
                      {m.players
                        .filter((p) => m.pack?.includes(p.id))
                        .map((p) => p.name)
                        .join(", ")}
                    </small>
                  )}
                </>
              ) : seen ? (
                "Maintiens pour revoir ton rôle"
              ) : (
                "Touche pour découvrir ton rôle"
              )}
            </button>
          )}
          {(m.shoot ||
            (!me.dead &&
              ["wolf", "cupid", "seer", "witch", "vote"].includes(
                m.phase,
              ))) && <Actions key={m.step} m={m} id={id} send={send} />}
          {m.phase === "debate" && host && (
            <button onClick={() => send("skip", { step: m.step })}>
              Passer au vote
            </button>
          )}
        </>
      )}
      {(me?.dead || !dark(m)) && <Roster key={"roster-" + m.step} m={m} />}
      {end && host && (
        <>
          <button onClick={() => send("replay")}>Rejouer</button>
          <button onClick={() => send("back")}>Retour au lobby</button>
        </>
      )}
      {m.history?.map((s, i) => (
        <small key={i}>{s}</small>
      ))}
    </div>
  );
}
