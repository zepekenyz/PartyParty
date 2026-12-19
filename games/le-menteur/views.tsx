import { gameName } from "../catalog";
import { useEffect, useRef, useState } from "react";
import { animate, motion } from "framer-motion";
import { Trophy, Timer, Check, LockKeyhole } from "lucide-react";
import { Rank } from "../../client/Fun";
import "./style.css";

type Player = {
  id: string;
  name: string;
  color: string;
  face: string;
  total: number;
  gain: number;
  fooled: number;
  tricked: number;
};
type Option = { id: string; text: string; mine: boolean };
export type Match = {
  roundId: string;
  turn: number;
  phase: "question" | "vote" | "reveal" | "scores" | "end";
  remaining: number;
  question: string;
  category: string;
  players: Player[];
  answered: string[];
  votes: number;
  options: Option[];
  voted?: string;
  ideas?: string[];
  reveal?: {
    id: string;
    text: string;
    truth: boolean;
    authors: string[];
    voters: string[];
  };
  source?: string;
};
type Props = { match: Match };
// La vérité est stockée en minuscules : sans cela, sa casse la trahirait.
const capital = (text: string) =>
  text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);
const format = (value: number) => value.toLocaleString("fr-FR");
function Clock({ match: m }: Props) {
  // Uniquement l'affichage : l'expiration est décidée par le serveur.
  const [seconds, set] = useState(Math.ceil(m.remaining / 1000));
  useEffect(() => {
    const end = performance.now() + m.remaining;
    const tick = () =>
      set(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 150);
    return () => clearInterval(timer);
  }, [m]);
  return (
    <strong className={seconds <= 10 ? "urgent" : ""}>
      <Timer />
      {seconds} s
    </strong>
  );
}
function Bar({ match: m }: Props) {
  return (
    <div className="lmBar">
      <span>Manche {m.turn}/6</span>
      {m.turn === 6 && <b>Finale · Points ×2</b>}
      {(m.phase === "question" || m.phase === "vote") && (
        <Clock key={m.phase} match={m} />
      )}
    </div>
  );
}
function Prompt({ match: m }: Props) {
  const [before, after] = m.question.split("___");
  return (
    <h2>
      {before}
      <em>___</em>
      {after}
    </h2>
  );
}
function Points({ p }: { p: Player }) {
  const [n, set] = useState(p.total - p.gain);
  useEffect(() => {
    const handle = animate(p.total - p.gain, p.total, {
      duration: 1.55,
      delay: 0.35,
      onUpdate: (x) => set(Math.round(x)),
    });
    return () => handle.stop();
  }, [p.total, p.gain]);
  return <strong>{format(n)}</strong>;
}
function Podium({ match: m }: Props) {
  const sorted = [...m.players].sort((a, b) => b.total - a.total);
  const rank = (p: Player) => sorted.findIndex((x) => x.total === p.total) + 1;
  function award(key: "fooled" | "tricked", label: string) {
    const best = Math.max(...sorted.map((p) => p[key]));
    const names = sorted.filter((p) => p[key] === best).map((p) => p.name);
    return (
      <div>
        {label}
        <strong>
          {!best
            ? "Aucun piège"
            : names.length === sorted.length
              ? "Tout le monde"
              : names.join(" · ")}
        </strong>
        {best > 0 && (
          <small>
            {best} vote{best > 1 ? "s" : ""}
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
      <div className="lmPodium">
        {sorted.slice(0, 3).map((p, i) => (
          <motion.div
            key={p.id}
            style={{ color: p.color }}
            initial={{ opacity: 0, y: 80 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: (2 - i) * 0.55 }}
          >
            <span>{p.face}</span>
            {p.name}
            <strong>{format(p.total)} pts</strong>
            <b
              style={{
                height: 24 - 5 * rank(p) + "vh",
                color: rank(p) === 1 ? "var(--lime)" : p.color,
              }}
            >
              {rank(p)}
            </b>
          </motion.div>
        ))}
      </div>
      <div className="lmAwards">
        {award("fooled", "Meilleur menteur")}
        {award("tricked", "Le plus naïf")}
      </div>
    </>
  );
}
export function Board({ match: m, code }: Props & { code: string }) {
  const r = m.reveal;
  const names = (ids: string[]) =>
    m.players
      .filter((p) => ids.includes(p.id))
      .map((p) => (
        <span key={p.id} style={{ color: p.color }}>
          {p.face} {p.name}
        </span>
      ));
  return (
    <div className={"lmBoard " + m.phase}>
      <div className="lmBrand">
        {gameName("le-menteur")} · {code}
      </div>
      {m.phase !== "end" && <Bar match={m} />}
      {m.phase === "question" && (
        <>
          <div className="lmLabel">{m.category}</div>
          <Prompt match={m} />
          <p>Invente une réponse crédible pour piéger tes amis.</p>
          <div className="lmFaces">
            {m.players.map((p) => (
              <motion.div
                key={p.id}
                animate={{
                  opacity: m.answered.includes(p.id) ? 1 : 0.42,
                  scale: m.answered.includes(p.id) ? 1.05 : 0.95,
                }}
                style={{ color: p.color }}
              >
                <span>
                  {p.face}
                  {m.answered.includes(p.id) && <Check />}
                </span>
                {p.name}
              </motion.div>
            ))}
          </div>
          <small>
            {m.answered.length} / {m.players.length} réponses ·{" "}
            {m.turn === 6 ? "2 000" : "1 000"} pts pour la vérité ·{" "}
            {m.turn === 6 ? "1 000" : "500"} par piège
          </small>
        </>
      )}
      {m.phase === "vote" && (
        <>
          <Prompt match={m} />
          <div className="lmOptions">
            {m.options.map((o, i) => (
              <div key={o.id}>
                <b>{i + 1}</b>
                {capital(o.text)}
              </div>
            ))}
          </div>
          <p>
            Trouve la vraie réponse · {m.votes}/{m.answered.length} votes
          </p>
        </>
      )}
      {m.phase === "reveal" && r && (
        <motion.div
          key={r.id}
          initial={{ opacity: 0, scale: 0.82 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", bounce: 0.32 }}
          className={r.truth ? "lmTruth" : "lmLie"}
        >
          <div className="lmLabel">
            {r.truth ? "La vraie réponse" : "C’était du bluff !"}
          </div>
          <h2>{capital(r.text)}</h2>
          {!r.truth && (
            <div className="lmNames">Proposé par {names(r.authors)}</div>
          )}
          <div className="lmNames">
            {r.truth ? "Bonne intuition" : "Dans le piège"} ·{" "}
            {r.voters.length ? names(r.voters) : "Personne"}
          </div>
          {m.source && (
            <small>
              Source · {new URL(m.source).hostname.replace(/^www\./, "")}
            </small>
          )}
        </motion.div>
      )}
      {m.phase === "scores" && (
        <>
          <h2>Classement de la manche</h2>
          <div className="lmRanks">
            {[...m.players]
              .sort((a, b) => b.gain - a.gain || b.total - a.total)
              .map((p, i) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.08 }}
                >
                  <span style={{ color: p.color }}>
                    {i + 1}. {p.face} {p.name}
                  </span>
                  <em>+{format(p.gain)}</em>
                  <Points p={p} />
                </motion.div>
              ))}
          </div>
          <small>Gain de la manche · Total des points</small>
        </>
      )}
      {m.phase === "end" && <Podium match={m} />}
    </div>
  );
}
type RemoteProps = Props & {
  id: string;
  host: boolean;
  canReplay: boolean;
  send: (type: string, data?: object) => void;
};
function Outcome({ match: m, id }: Props & { id: string }) {
  const r = m.reveal!,
    fell = r.voters.includes(id),
    victims = r.voters.length;
  const [mood, text] = r.truth
    ? fell
      ? ["🎯", "Bien vu !"]
      : ["🙈", "La vérité t’a échappé"]
    : fell
      ? ["😱", "Le piège a marché sur toi !"]
      : r.authors.includes(id)
        ? victims
          ? ["😈", victims + " piégé" + (victims > 1 ? "s" : "") + " !"]
          : ["😅", "Personne n’a mordu"]
        : ["👀", "Regarde la TV"];
  return (
    <h2>
      <span className="fnMood">{mood}</span>
      {text}
    </h2>
  );
}
export function Remote({ match: m, id, host, canReplay, send }: RemoteProps) {
  const me = m.players.find((p) => p.id === id);
  const answered = m.answered.includes(id);
  const bluff = useRef<HTMLInputElement>(null);
  const trapped =
    !!m.reveal &&
    !m.reveal.truth &&
    m.reveal.voters.includes(id) &&
    m.phase === "reveal";
  useEffect(() => {
    if (me) navigator.vibrate?.(trapped ? [150, 80, 150] : 75);
  }, [m.phase, m.roundId, trapped ? m.reveal?.id : null]);
  if (m.phase === "end")
    return (
      <div className="lmPad">
        <Rank players={m.players} id={id} />
        <h2>{me ? format(me.total) + " pts" : "À toi de jouer !"}</h2>
        {host ? (
          <>
            <button
              className="cta"
              disabled={!canReplay}
              onClick={() => send("replay")}
            >
              Rejouer
            </button>
            {!canReplay && <small>Deux joueurs connectés minimum</small>}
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
      <div className="lmPad">
        <h2>Ta place est réservée</h2>
        <p>Tu joueras à la prochaine partie.</p>
      </div>
    );
  if (m.phase === "reveal")
    return (
      <div className="lmPad">
        <Outcome match={m} id={id} />
        <em>+{format(me.gain)} pts</em>
      </div>
    );
  if (m.phase === "scores")
    return (
      <div className="lmPad">
        <Bar match={m} />
        <h2>+{format(me.gain)} pts</h2>
        <p>Total · {format(me.total)} pts</p>
      </div>
    );
  return (
    <div className="lmPad">
      <Bar match={m} />
      {m.phase === "question" ? (
        answered ? (
          <>
            <h2>Bluff envoyé !</h2>
            <p>
              {m.answered.length}/{m.players.length} réponses
            </p>
          </>
        ) : (
          <form
            key={m.roundId}
            onSubmit={(e) => {
              e.preventDefault();
              send("answer", {
                roundId: m.roundId,
                text: new FormData(e.currentTarget).get("bluff"),
              });
            }}
          >
            <Prompt match={m} />
            <label>
              Ta fausse réponse
              <input
                name="bluff"
                ref={bluff}
                placeholder="Invente un bluff…"
                autoComplete="off"
                maxLength={40}
                required
              />
            </label>
            <button className="cta">Valider</button>
            {!!m.ideas?.length && (
              <>
                <small>Pas d’idée ? Pioche un bluff :</small>
                <div className="lmIdeas">
                  {m.ideas.map((text) => (
                    <button
                      type="button"
                      key={text}
                      onClick={() => (bluff.current!.value = text)}
                    >
                      {capital(text)}
                    </button>
                  ))}
                </div>
              </>
            )}
          </form>
        )
      ) : !answered ? (
        <p>Temps écoulé. Rendez-vous à la prochaine manche !</p>
      ) : (
        <>
          <small>
            {m.voted ? "Vote enregistré" : "Quelle est la vraie réponse ?"}
          </small>
          <div className="lmChoices">
            {m.options.map((o, i) => (
              <button
                key={o.id}
                disabled={o.mine || !!m.voted}
                aria-pressed={m.voted === o.id}
                onClick={() =>
                  send("vote", { roundId: m.roundId, option: o.id })
                }
              >
                {o.mine ? <LockKeyhole /> : <b>{i + 1}</b>}
                {capital(o.text)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
