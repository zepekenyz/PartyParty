import { gameName } from "../catalog";
import { useEffect, useState } from "react";
import { animate, motion } from "framer-motion";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Timer,
  Trophy,
} from "lucide-react";
import { themes } from "./rules";
import { Rank } from "../../client/Fun";
import "./style.css";

type Player = {
  id: string;
  name: string;
  color: string;
  face: string;
  total: number;
  gain: number;
  correct: number;
  frames: number;
  predictable: number;
};
type Entry = { text: string; key: string; number: number; count: number };
type Choice = {
  text: string;
  key: string;
  turn: number;
  question: string;
  author: string;
};
export type Match = {
  kind: "qui-a-ecrit";
  phase:
    | "question"
    | "guess"
    | "ballots"
    | "reveal"
    | "scores"
    | "favorite"
    | "winner"
    | "end";
  turn: number;
  step: string;
  remaining: number;
  players: Player[];
  question?: string;
  answered?: string[];
  entry?: Entry;
  receipt?: string;
  ballots?: [string, string][];
  author?: string;
  frame?: boolean;
  voted?: boolean;
  count?: number;
  eligible?: number;
  choices?: Choice[];
  winner?: Choice;
};
type Props = { match: Match };
type Pad = Props & {
  id: string;
  host: boolean;
  send: (type: string, data?: object) => void;
  canReplay: boolean;
};
export function Config({
  theme,
  send,
}: {
  theme: string;
  send: (type: string, data?: object) => void;
}) {
  return (
    <div className="uiThemes" role="group" aria-label="Thème des questions">
      {Object.entries(themes).map(([id, label]) => (
        <button
          key={id}
          aria-pressed={id === theme}
          onClick={() => send("settings", { options: { theme: id } })}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
const fmt = (n: number) => n.toLocaleString("fr-FR");
const who = (m: Match, id: string) => m.players.find((p) => p.id === id)!;
function Name({ p }: { p: Player }) {
  return (
    <span className="ipName" style={{ color: p.color }}>
      {p.face} {p.name}
    </span>
  );
}
function Bar({ match: m }: Props) {
  const [seconds, set] = useState(Math.ceil(m.remaining / 1000));
  useEffect(() => {
    const end = performance.now() + m.remaining;
    const tick = () =>
      set(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const id = setInterval(tick, 180);
    return () => clearInterval(id);
  }, [m]);
  return (
    <div className="ipBar">
      {m.phase === "favorite" ? (
        "Vote bonus"
      ) : (
        <>
          Manche {m.turn}/4{" "}
          {m.turn === 4 && <span className="qaDouble">Points ×2</span>}
        </>
      )}
      {["question", "guess", "favorite"].includes(m.phase) && (
        <strong className={seconds <= 5 ? "hot" : ""}>
          <Timer />
          {seconds} s
        </strong>
      )}
    </div>
  );
}
function Points({ p }: { p: Player }) {
  const [total, set] = useState(p.total - p.gain);
  useEffect(() => {
    const a = animate(p.total - p.gain, p.total, {
      duration: 1.55,
      delay: 0.35,
      onUpdate: (x) => set(Math.round(x)),
    });
    return () => a.stop();
  }, [p.total, p.gain]);
  return <strong>{fmt(total)}</strong>;
}
function Podium({ match: m }: Props) {
  const sorted = [...m.players].sort((a, b) => b.total - a.total);
  function title(label: string, key: "correct" | "predictable" | "frames") {
    const n = Math.max(...sorted.map((p) => p[key]));
    const names = sorted.filter((p) => p[key] === n).map((p) => p.name);
    return (
      <div>
        {label}
        <strong>
          {!n
            ? "Non attribué"
            : names.length === sorted.length
              ? "Tout le monde"
              : names.join(" · ")}
        </strong>
        {n > 0 && (
          <small>
            {n}{" "}
            {key === "frames"
              ? n > 1
                ? "coups montés"
                : "coup monté"
              : key === "correct"
                ? n > 1
                  ? "auteurs trouvés"
                  : "auteur trouvé"
                : n > 1
                  ? "votes justes reçus"
                  : "vote juste reçu"}
          </small>
        )}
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
              initial={{ opacity: 0, y: 65 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: (2 - i) * 0.5 }}
            >
              <Name p={p} />
              <strong>{fmt(p.total)} pts</strong>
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
        {title("Le plus prévisible", "predictable")}
        {title("Agent double", "frames")}
        {title("Sherlock", "correct")}
      </div>
      {m.winner && (
        <p className="qaRecap">
          ♥ « {m.winner.text} » · <Name p={who(m, m.winner.author)} />
        </p>
      )}
    </>
  );
}
function Votes({ match: m }: Props) {
  return (
    <div
      className="qaVotes"
      style={{
        gridTemplateColumns:
          "repeat(" + Math.min(m.players.length, 4) + ",minmax(0,1fr))",
      }}
    >
      {m.players.map((p) => (
        <div key={p.id}>
          <Name p={p} />
          <div>
            {m.ballots?.map(
              ([from, to], i) =>
                to === p.id && (
                  <motion.span
                    key={from}
                    initial={{ y: -50, scale: 0.4, opacity: 0 }}
                    animate={{ y: 0, scale: 1, opacity: 1 }}
                    transition={{ delay: i * 0.5, type: "spring" }}
                    title={who(m, from).name}
                  >
                    {who(m, from).face}
                    <small style={{ color: who(m, from).color }}>
                      {who(m, from).name}
                    </small>
                  </motion.span>
                ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
export function Board({ match: m, code }: Props & { code: string }) {
  const e = m.entry;
  return (
    <div className={"ipBoard qaBoard " + m.phase}>
      <div className="ipBrand">
        {gameName("qui-a-ecrit")} · {code}
      </div>
      {!["winner", "end"].includes(m.phase) && <Bar match={m} key={m.step} />}
      {m.phase === "question" && (
        <>
          <h2>{m.question}</h2>
          <p>Réponds franchement ou imite quelqu’un autour de la table.</p>
          <div className="qaFaces">
            {m.players.map((p) => {
              const ok = m.answered?.includes(p.id);
              return (
                <motion.div
                  key={p.id}
                  animate={{ opacity: ok ? 1 : 0.48, scale: ok ? 1.06 : 1 }}
                  style={{ color: p.color }}
                >
                  <span>
                    {p.face}
                    {ok && <Check />}
                  </span>
                  {p.name}
                </motion.div>
              );
            })}
          </div>
          <small>
            {m.answered?.length}/{m.players.length} réponses ·{" "}
            {m.turn === 4 ? "1 000" : "500"} pts par auteur trouvé ·{" "}
            {m.turn === 4 ? 600 : 300} par ami piégé
          </small>
        </>
      )}
      {e && (
        <>
          <div className="qaLabel">
            Réponse {e.number}/{e.count} · {m.question}
          </div>
          <motion.h2
            key={e.key}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
          >
            « {e.text} »
          </motion.h2>
          {m.phase === "guess" && (
            <p>
              Qui a écrit ça ? · {m.count}/{m.players.length} votes
            </p>
          )}
          {m.phase === "ballots" && (
            <>
              <small>
                {m.ballots?.length
                  ? "Les votes sous chaque suspect"
                  : "Aucun vote"}
              </small>
              <Votes match={m} />
            </>
          )}
          {m.phase === "reveal" && m.author && (
            <motion.div
              className="qaAuthor"
              initial={{ scale: 0.55, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", bounce: 0.45 }}
            >
              <small>La plume derrière cette réponse</small>
              <Name p={who(m, m.author)} />
              {m.frame && (
                <strong>
                  Coup monté · +{m.turn === 4 ? "1 000" : "500"} pts
                </strong>
              )}
            </motion.div>
          )}
        </>
      )}
      {m.phase === "scores" && (
        <>
          <h3>Classement de la manche</h3>
          <div className="ipRows">
            {[...m.players]
              .sort((a, b) => b.gain - a.gain || b.total - a.total)
              .map((p, i) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.07 }}
                >
                  <Name p={p} />
                  <em>+{fmt(p.gain)}</em>
                  <Points p={p} />
                </motion.div>
              ))}
          </div>
          <small>Gains de la manche · Total des points</small>
        </>
      )}
      {m.phase === "favorite" && (
        <>
          <Heart className="qaHeart" />
          <h2>La réponse préférée de la soirée</h2>
          <p>
            Vote sur ton téléphone · {m.count}/{m.eligible} votes
          </p>
          <small>Pour le plaisir, sans points supplémentaires</small>
        </>
      )}
      {m.phase === "winner" && m.winner && (
        <>
          <Heart className="qaHeart" />
          <h3>La réponse préférée de la soirée</h3>
          <p>{m.winner.question}</p>
          <motion.h2 initial={{ scale: 0.7 }} animate={{ scale: 1 }}>
            « {m.winner.text} »
          </motion.h2>
          <h3>
            <Name p={who(m, m.winner.author)} />
          </h3>
        </>
      )}
      {m.phase === "end" && <Podium match={m} />}
    </div>
  );
}
function Favorites({ match: m, send }: Pad) {
  const [page, setPage] = useState(0);
  const choices = m.choices || [];
  const pages = Math.ceil(choices.length / 3);
  if (!pages) return <p>Tu n’as pas de réponse à départager.</p>;
  if (m.voted) return <h2>Vote enregistré</h2>;
  return (
    <>
      <h2>Ta réponse préférée ?</h2>
      <div className="qaList">
        {choices.slice(page * 3, page * 3 + 3).map((c) => (
          <button
            key={c.key}
            onClick={() => send("favorite", { step: m.step, key: c.key })}
          >
            <small>
              Manche {c.turn} · {who(m, c.author).name}
            </small>
            {c.text}
          </button>
        ))}
      </div>
      {pages > 1 && (
        <div className="qaNav">
          <button
            className="secondary"
            disabled={!page}
            aria-label="Précédent"
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft />
          </button>
          {page + 1} / {pages}
          <button
            className="secondary"
            disabled={page === pages - 1}
            aria-label="Suivant"
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
    </>
  );
}
export function Remote(props: Pad) {
  const { match: m, id, host, canReplay, send } = props;
  const me = m.players.find((p) => p.id === id);
  const mine = !!m.entry && m.entry.key === m.receipt;
  const guessed = m.ballots?.some(
    ([from, to]) => from === id && to === m.author,
  );
  useEffect(() => {
    if (!me) return;
    if (m.phase === "guess" || m.phase === "favorite") navigator.vibrate?.(95);
    if (m.phase === "reveal" && m.author === id)
      navigator.vibrate?.([90, 65, 130]);
  }, [m.step, id]);
  if (m.phase === "end")
    return (
      <div className="ipPad">
        <Rank players={m.players} id={id} />
        <h2>{me ? fmt(me.total) + " pts" : "Prêt à jouer ?"}</h2>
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
  return (
    <div className="ipPad qaPad">
      {m.phase !== "winner" && <Bar match={m} key={"clock" + m.step} />}
      {m.phase === "question" &&
        (m.answered?.includes(id) ? (
          <h2>Réponse envoyée !</h2>
        ) : (
          <form
            key={m.step}
            onSubmit={(ev) => {
              ev.preventDefault();
              send("answer", {
                text: new FormData(ev.currentTarget).get("text"),
                step: m.step,
              });
            }}
          >
            <h2>{m.question}</h2>
            <small>
              Astuce : tu peux répondre comme si tu étais quelqu'un d'autre 😏
            </small>
            <input
              name="text"
              aria-label="Ta réponse"
              maxLength={60}
              placeholder="Ta réponse · 60 caractères"
              required
              autoComplete="off"
            />
            <button className="cta">Valider</button>
          </form>
        ))}
      {m.phase === "guess" &&
        (m.voted ? (
          <h2>Vote enregistré</h2>
        ) : (
          <>
            <div className="qaHint">
              {mine
                ? "C'est ta réponse ! Vote pour quelqu'un d'autre pour brouiller les pistes"
                : "Qui a écrit cette réponse ? Choisis un joueur sur ton téléphone."}
            </div>
            <div className="ipChoices">
              {m.players
                .filter((p) => p.id !== id)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => send("vote", { step: m.step, target: p.id })}
                  >
                    <Name p={p} />
                  </button>
                ))}
            </div>
          </>
        ))}
      {m.phase === "reveal" && (
        <h2>
          <span className="fnMood">
            {m.author === id ? "🫣" : guessed ? "🎯" : "🙈"}
          </span>
          {m.author === id
            ? "C’était ta réponse !"
            : guessed
              ? "Bien vu !"
              : "Raté !"}
        </h2>
      )}
      {["ballots", "winner"].includes(m.phase) && (
        <h2>Regarde le grand écran !</h2>
      )}
      {m.phase === "scores" && (
        <>
          <h2>+{fmt(me.gain)} pts</h2>
          <small>Total · {fmt(me.total)} pts</small>
        </>
      )}
      {m.phase === "favorite" && <Favorites {...props} />}
    </div>
  );
}
