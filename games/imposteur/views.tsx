import { gameName } from "../catalog";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  Fingerprint,
  Check,
  Timer,
  Trophy,
  ArrowRight,
} from "lucide-react";
import { Rank } from "../../client/Fun";
import "./style.css";

type Player = {
  id: string;
  name: string;
  color: string;
  face: string;
  online: boolean;
  clues: (string | null)[];
  total: number;
  gain: number;
  correct: number;
  bluffs: number;
  suspicions: number;
};
export type Match = {
  kind: "imposteur";
  phase:
    | "secret"
    | "clue"
    | "debate"
    | "vote"
    | "ballots"
    | "verdict"
    | "guess"
    | "result"
    | "scores"
    | "end";
  step: string;
  turn: number;
  remaining: number;
  players: Player[];
  voted: string[];
  traitor?: boolean;
  active?: string;
  lap?: number;
  word?: string;
  prompt?: boolean;
  selected?: string | null;
  ballots?: [string, string][];
  result?: {
    spy: string;
    common: string;
    other: string;
    tie: boolean;
    stolen: boolean;
    caught: boolean;
  };
};
type Props = { match: Match };
const points = (n: number) => n.toLocaleString("fr-FR");
function Bar({ match: m }: Props) {
  const [seconds, set] = useState(Math.ceil(m.remaining / 1000));
  useEffect(() => {
    const end = performance.now() + m.remaining;
    const tick = () =>
      set(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const handle = setInterval(tick, 200);
    return () => clearInterval(handle);
  }, [m]);
  return (
    <div className="ipBar">
      Manche {m.turn}/5 {m.lap && <span>Tour {m.lap}/2</span>}
      {["secret", "clue", "debate", "vote", "guess"].includes(m.phase) && (
        <strong className={seconds <= 5 ? "hot" : ""}>
          <Timer />
          {seconds} s
        </strong>
      )}
    </div>
  );
}
function Person({ p }: { p: Player }) {
  return (
    <span
      className="ipName"
      style={{ color: p.color, opacity: p.online ? 1 : 0.6 }}
    >
      {p.face} {p.name}
    </span>
  );
}
function Table({ match: m }: Props) {
  const voting = m.phase === "vote";
  return (
    <div className="ipTable">
      <div>
        <small>Joueur</small>
        <small>Indice 01</small>
        <small>Indice 02</small>
      </div>
      {m.players.map((p) => (
        <div key={p.id} className={m.active === p.id ? "current" : ""}>
          <div>
            <Person p={p} />
            {voting && m.voted.includes(p.id) && <Check />}
          </div>
          {p.clues.map((c, i) => (
            <span key={i}>
              {c ?? (p.id === m.active && i + 1 === m.lap ? "En cours…" : "—")}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
function Podium({ match: m }: Props) {
  const sorted = [...m.players].sort((a, b) => b.total - a.total);
  function title(label: string, key: "correct" | "bluffs" | "suspicions") {
    const high = Math.max(...sorted.map((p) => p[key]));
    const winners = sorted.filter((p) => p[key] === high);
    return (
      <div>
        {label}
        <strong>
          {high === 0
            ? "Non attribué"
            : winners.length === sorted.length
              ? "Tout le monde"
              : winners.map((p) => p.name).join(" · ")}
        </strong>
        <small>
          {high}{" "}
          {key === "bluffs"
            ? high > 1
              ? "victoires"
              : "victoire"
            : key === "correct"
              ? high > 1
                ? "votes justes"
                : "vote juste"
              : high > 1
                ? "votes reçus"
                : "vote reçu"}
        </small>
      </div>
    );
  }
  return (
    <>
      <h2>
        <Trophy /> Podium final
      </h2>
      <div className="ipPodium">
        {sorted.slice(0, 3).map((p, i) => {
          const rank = 1 + sorted.findIndex((x) => x.total === p.total);
          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: (2 - i) * 0.45 }}
            >
              <Person p={p} />
              <strong>{points(p.total)} pts</strong>
              <b
                style={{
                  height: 24 - rank * 5 + "vh",
                  color: rank === 1 ? "var(--lime)" : p.color,
                }}
              >
                {rank}
              </b>
            </motion.div>
          );
        })}
      </div>
      <div className="ipTitles">
        {title("Maître du bluff", "bluffs")}
        {title("Détective", "correct")}
        {title("Le plus suspect", "suspicions")}
      </div>
    </>
  );
}
export function Board({ match: m, code }: Props & { code: string }) {
  const player = (id: string) => m.players.find((p) => p.id === id)!;
  const r = m.result;
  return (
    <div className="ipBoard">
      <div className="ipBrand">
        {gameName("imposteur")} · {code}
      </div>
      {m.phase !== "end" && <Bar match={m} key={m.step} />}
      {m.phase === "secret" && (
        <>
          <Fingerprint className="ipScan" />
          <h2>Mémorisez votre mot...</h2>
          <p>Un joueur a un mot différent. Gardez le vôtre secret.</p>
        </>
      )}
      {m.phase === "clue" && m.active && (
        <>
          <h3>
            À toi de jouer, <Person p={player(m.active)} />
          </h3>
          <Table match={m} />
        </>
      )}
      {m.phase === "debate" && (
        <>
          <h3>Débattez !</h3>
          <Table match={m} />
        </>
      )}
      {m.phase === "vote" && (
        <>
          <h3>
            Qui est l’imposteur ?{" "}
            <em>
              {m.voted.length}/{m.players.length} votes
            </em>
          </h3>
          <Table match={m} />
        </>
      )}
      {m.phase === "ballots" && (
        <>
          <h3>Les votes</h3>
          <div className="ipRows">
            {m.ballots?.length ? (
              m.ballots.map(([from, to], i) => (
                <motion.div
                  key={from}
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.65 }}
                >
                  <Person p={player(from)} />
                  <ArrowRight />
                  <Person p={player(to)} />
                </motion.div>
              ))
            ) : (
              <p>Aucun vote</p>
            )}
          </div>
        </>
      )}
      {m.phase === "verdict" && (
        <>
          <p>{m.selected ? "Le groupe a désigné…" : "Égalité des votes"}</p>
          <motion.h2 initial={{ scale: 0.6 }} animate={{ scale: 1 }}>
            {m.selected ? (
              <Person p={player(m.selected)} />
            ) : (
              "Personne n’est éliminé"
            )}
          </motion.h2>
        </>
      )}
      {m.phase === "guess" && (
        <>
          <h2>Imposteur démasqué !</h2>
          <p>
            Dernière chance de voler la victoire en devinant le mot du groupe.
          </p>
        </>
      )}
      {r && (
        <>
          <h3>
            {r.stolen
              ? "Victoire volée !"
              : r.caught
                ? "Le groupe gagne !"
                : r.tie
                  ? "Égalité · L’imposteur gagne !"
                  : "L’imposteur gagne !"}
          </h3>
          <div className="ipPair">
            {[r.common, r.other].map((w, i) => (
              <motion.div
                key={w}
                initial={{ opacity: 0, rotateY: 90 }}
                animate={{ opacity: 1, rotateY: 0 }}
                transition={{ delay: 0.35 + i * 0.85, duration: 0.55 }}
              >
                {i ? "Mot de l’imposteur" : "Mot du groupe"}
                <strong>{w}</strong>
              </motion.div>
            ))}
          </div>
          <h3>
            Imposteur <Person p={player(r.spy)} />
          </h3>
        </>
      )}
      {m.phase === "scores" && (
        <>
          <h3>Classement · Total des points</h3>
          <div className="ipRows">
            {[...m.players]
              .sort((a, b) => b.total - a.total)
              .map((p, i) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                >
                  <Person p={p} />
                  <em>+{points(p.gain)}</em>
                  <strong>{points(p.total)}</strong>
                </motion.div>
              ))}
          </div>
        </>
      )}
      {m.phase === "end" && <Podium match={m} />}
    </div>
  );
}
type PadProps = Props & {
  id: string;
  host: boolean;
  canReplay: boolean;
  send: (type: string, data?: object) => void;
};
function Secret({ word }: { word: string }) {
  const [hidden, hide] = useState(false);
  return (
    <div className="ipSecret">
      Ton mot :<h2>{hidden ? "••••••" : word}</h2>
      <button className="secondary" onClick={() => hide(!hidden)}>
        {hidden ? <Eye /> : <EyeOff />}
        {hidden ? "Afficher" : "Masquer"}
      </button>
    </div>
  );
}
export function Remote({ match: m, id, host, canReplay, send }: PadProps) {
  const me = m.players.find((p) => p.id === id);
  const active = m.players.find((p) => p.id === m.active);
  const mine = active?.id === id;
  const voted = m.voted.includes(id);
  useEffect(() => {
    if (me && (mine || m.phase === "vote")) navigator.vibrate?.([110, 70, 110]);
  }, [m.step, id]);
  if (m.phase === "end")
    return (
      <div className="ipPad">
        <Rank players={m.players} id={id} />
        <h2>{me ? points(me.total) + " pts" : "Prêt à jouer ?"}</h2>
        {host ? (
          <>
            <button
              className="cta"
              disabled={!canReplay}
              onClick={() => send("replay")}
            >
              Rejouer
            </button>
            {!canReplay && <small>Trois joueurs connectés minimum</small>}
            <button className="secondary" onClick={() => send("back")}>
              Changer de jeu
            </button>
          </>
        ) : (
          <p>En attente de l’hôte…</p>
        )}
      </div>
    );
  if (!me)
    return (
      <div className="ipPad">
        <h2>Ta place est réservée</h2>
        <p>Tu joueras à la prochaine partie.</p>
      </div>
    );
  const guessing = m.phase === "guess" && m.prompt;
  return (
    <div className="ipPad">
      <Bar key={"timer-" + m.step} match={m} />
      {m.word && m.phase !== "vote" && <Secret key={m.turn} word={m.word} />}
      {m.phase === "secret" && (
        <p>Et si c’était toi, l’imposteur ? Personne ne le sait encore.</p>
      )}
      {(mine || guessing) && (
        <form
          key={m.step}
          onSubmit={(e) => {
            e.preventDefault();
            send(guessing ? "guess" : "clue", {
              step: m.step,
              text: new FormData(e.currentTarget).get("word"),
            });
          }}
        >
          <label>
            {guessing
              ? "Dernière chance ! Quel est le mot des autres ?"
              : "À toi ! Donne un seul mot-indice."}
            <input
              name="word"
              autoComplete="off"
              placeholder={guessing ? "Le mot du groupe" : "Ton indice"}
              maxLength={guessing ? 60 : 20}
              required
            />
          </label>
          <button className="cta">
            {guessing ? "Tenter ma chance" : "Valider"}
          </button>
        </form>
      )}
      {m.phase === "clue" && !mine && active && (
        <p>
          C’est au tour de <Person p={active} />
        </p>
      )}
      {m.phase === "debate" && (
        <>
          <h2>Débattez !</h2>
          {host && (
            <button
              className="cta"
              onClick={() => send("skip", { step: m.step })}
            >
              Passer au vote
            </button>
          )}
        </>
      )}
      {m.phase === "vote" &&
        (voted ? (
          <h2>Vote enregistré</h2>
        ) : (
          <>
            <h2>Qui soupçonnes-tu ?</h2>
            <div className="ipChoices">
              {m.players
                .filter((p) => p.id !== id)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => send("vote", { target: p.id, step: m.step })}
                  >
                    <Person p={p} />
                    <small className="ipClues">
                      {p.clues.filter(Boolean).join(" · ") || "Aucun indice"}
                    </small>
                  </button>
                ))}
            </div>
          </>
        ))}
      {m.traitor !== undefined && (
        <h2>
          <span className="fnMood">{m.traitor ? "🕵️" : "🤝"}</span>
          {m.traitor ? "C’était toi, l’imposteur !" : "Tu étais avec le groupe"}
        </h2>
      )}
      {(["ballots", "verdict"].includes(m.phase) ||
        (m.phase === "guess" && !guessing)) && (
        <h2>Regarde le grand écran !</h2>
      )}
      {m.phase === "scores" && (
        <>
          <h2>+{points(me.gain)} pts</h2>
          <small>Total · {points(me.total)} pts</small>
        </>
      )}
    </div>
  );
}
