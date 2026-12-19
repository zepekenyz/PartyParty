import { gameName, SITE_NAME } from "../catalog";
import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  Download,
  Timer,
  MessagesSquare,
  Lightbulb,
  ArrowRight,
} from "lucide-react";
import { Drawing, Picture, paint, type Stroke } from "../shared/Drawing";
import { ideas } from "./idees";
import "./style.css";

type Player = { id: string; name: string; color: string; face: string };
type Content = string | Stroke[];
type Entry = {
  id: string;
  content: Content | null;
  missing?: string;
  laughs: number;
  fire: number;
};
type Award = { id?: string; chain: number; amount: number };
export type Match = {
  kind: "telephone-casse";
  phase: "write" | "draw" | "describe" | "show" | "compare" | "end";
  step: string;
  players: Player[];
  number: number;
  remaining: number;
  done: string[];
  previous?: Content;
  draft?: Content;
  chain?: number;
  cursor?: number;
  messages?: Entry[];
  reaction?: { key: string; emoji: string };
  reacted?: string[];
  awards?: (Award | null)[];
  chains?: Entry[][];
};
type Props = { match: Match };
type Pad = Props & {
  online: boolean;
  id: string;
  host: boolean;
  send: (type: string, data?: object, quiet?: boolean) => void;
  canReplay: boolean;
};
const player = (m: Match, id: string) => m.players.find((p) => p.id === id)!;
const labels = {
  write: "Écrivez !",
  draw: "Dessinez !",
  describe: "Décrivez !",
  show: "Révélation",
  compare: "Avant et après",
  end: "Les prix",
};
function Clock({ match: m, buzz = false }: Props & { buzz?: boolean }) {
  const [seconds, set] = useState(Math.ceil(m.remaining / 1000));
  const warned = useRef(false);
  useEffect(() => {
    if (buzz) navigator.vibrate?.(110);
  }, [buzz]);
  useEffect(() => {
    const end = performance.now() + m.remaining;
    function tick() {
      const n = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      set(n);
      if (buzz && n <= 10 && n > 0 && !warned.current) {
        navigator.vibrate?.([90, 60, 90]);
        warned.current = true;
      }
    }
    tick();
    const h = setInterval(tick, 160);
    return () => clearInterval(h);
  }, [m, buzz]);
  return (
    <div className="ipBar">
      Étape {m.number}/{m.players.length}{" "}
      <strong className={seconds <= 10 ? "hot" : ""}>
        <Timer />
        {seconds} s
      </strong>
    </div>
  );
}
function Message({
  item,
  m,
  replay = false,
}: {
  item: Entry;
  m: Match;
  replay?: boolean;
}) {
  const p = player(m, item.id);
  return (
    <motion.div
      className="tcBubble"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div style={{ color: p.color }}>
        {p.face} {p.name}
      </div>
      {Array.isArray(item.content) ? (
        <Picture lines={item.content} animate={replay} />
      ) : (
        <strong>{item.content || item.missing}</strong>
      )}
      {(item.laughs > 0 || item.fire > 0) && (
        <small>
          😂 {item.laughs}　🔥 {item.fire}
        </small>
      )}
    </motion.div>
  );
}
function Thread({ match: m }: Props) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [m.cursor, m.reaction?.key]);
  return (
    <div className="tcThread" ref={list}>
      {m.messages!.map((item, i) => (
        <Message item={item} key={i} m={m} replay={i === m.cursor} />
      ))}
    </div>
  );
}
// Image verticale autonome : les traits utilisent exactement le même rendu que la manette.
function download(m: Match, index: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#090b18";
  ctx.fillRect(0, 0, 1080, 1920);
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    max = 940,
  ) {
    ctx.fillStyle = color;
    ctx.font = "750 " + size + "px 'Inter Variable',sans-serif";
    ctx.fillText(value, x, y, max);
  }
  text("TÉLÉPHONE CASSÉ", 60, 94, 63, "#c0ff38");
  text("CHAÎNE " + (index + 1), 65, 151, 31, "#4cecff");
  const chain = m.chains![index];
  const weight = chain.reduce(
    (sum, item) => sum + (Array.isArray(item.content) ? 2.4 : 1),
    0,
  );
  const unit = 1620 / weight;
  let y = 188;
  for (const [i, item] of chain.entries()) {
    const p = player(m, item.id),
      h = unit * (Array.isArray(item.content) ? 2.4 : 1) - 12,
      x = i % 2 ? 108 : 48;
    ctx.fillStyle = "#191e32";
    ctx.beginPath();
    ctx.roundRect(x, y, 924, h, 25);
    ctx.fill();
    text(p.face + " " + p.name, x + 26, y + 36, 30, p.color, 540);
    if (item.laughs || item.fire)
      text(
        "😂 " + item.laughs + "    🔥 " + item.fire,
        x + 680,
        y + 36,
        28,
        "white",
        205,
      );
    if (Array.isArray(item.content)) {
      const scale = Math.min((h - 72) / 450, 1.45);
      ctx.save();
      ctx.translate(x + 462 - 300 * scale, y + 25 + (h - 450 * scale) / 2);
      ctx.scale(scale, scale);
      paint(ctx, item.content);
      ctx.restore();
    } else {
      const chars = Array.from(item.content || item.missing || "");
      const lines =
        chars.length > 42
          ? [chars.slice(0, 34).join(""), chars.slice(34).join("")]
          : [chars.join("")];
      lines.forEach((v, j) =>
        text(
          v,
          x + 26,
          y +
            h / 2 +
            (lines.length === 1 ? 30 : 14) +
            j * Math.min(42, h * 0.3),
          Math.min(49, h * 0.27),
          "#ffffff",
          865,
        ),
      );
    }
    y += h + 12;
  }
  text(SITE_NAME, 65, 1870, 32, "#a4a6bc");
  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = SITE_NAME + "-chaine-" + (index + 1) + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }, "image/png");
}
export function Board({ match: m, code }: Props & { code: string }) {
  const msg = m.messages;
  return (
    <div className="ipBoard tcBoard">
      <div className="ipBrand">
        {gameName("telephone-casse")} · {code}
      </div>
      {m.phase === "end" ? (
        <>
          <h2>Les prix de la soirée</h2>
          <div className="ipTitles">
            {[
              "Meilleur dessin",
              "Meilleure trahison",
              "Chaîne de la soirée",
            ].map((name, i) => {
              const win = m.awards![i],
                p = win?.id ? player(m, win.id) : null;
              return (
                <motion.div
                  key={name}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.3 }}
                >
                  {name}
                  <strong>
                    {!win
                      ? "Non attribué"
                      : p
                        ? p.face + " " + p.name
                        : "Chaîne " + (win.chain + 1)}
                  </strong>
                  {win && (
                    <small>
                      {win.amount}{" "}
                      {i === 2
                        ? "réaction" + (win.amount > 1 ? "s" : "")
                        : "😂"}
                    </small>
                  )}
                </motion.div>
              );
            })}
          </div>
          <h3>Télécharger les chaînes</h3>
          <div className="tcDownloads">
            {m.chains!.map((chain, i) => (
              <button
                key={i}
                className="secondary"
                onClick={() => download(m, i)}
              >
                <Download />
                {i + 1} · {player(m, chain[0].id).name}
              </button>
            ))}
          </div>
        </>
      ) : msg ? (
        <>
          <h3>
            Chaîne {m.chain! + 1}/{m.players.length} ·{" "}
            {m.phase === "compare"
              ? "Avant et après"
              : "Étape " + (m.cursor! + 1) + "/" + m.players.length}
          </h3>
          {m.phase === "compare" ? (
            <div className="tcCompare">
              <Message item={msg[0]} m={m} />
              <ArrowRight />
              <Message item={msg.at(-1)!} m={m} />
            </div>
          ) : (
            <Thread key={m.chain} match={m} />
          )}
          {m.reaction && (
            <motion.div
              key={m.reaction.key}
              className="tcFloat"
              initial={{ y: 0, opacity: 1, scale: 0.5 }}
              animate={{ y: "-65vh", opacity: 0, scale: 1.5, rotate: 20 }}
              transition={{ duration: 2 }}
            >
              {m.reaction.emoji}
            </motion.div>
          )}
        </>
      ) : (
        <>
          <Clock key={m.step} match={m} />
          <MessagesSquare className="ipScan" />
          <h2>{labels[m.phase]}</h2>
          <div className="qaFaces">
            {m.players.map((p) => (
              <motion.div
                key={p.id}
                style={{ color: p.color }}
                animate={{ opacity: m.done.includes(p.id) ? 1 : 0.45 }}
              >
                <span>
                  {p.face}
                  {m.done.includes(p.id) && <Check />}
                </span>
                {p.name}
              </motion.div>
            ))}
          </div>
          <small>
            {m.done.length}/{m.players.length} ont terminé
          </small>
        </>
      )}
    </div>
  );
}
function Editor({ match: m, send, id, online }: Pad) {
  const draw = m.phase === "draw";
  const [text, set] = useState(typeof m.draft === "string" ? m.draft : "");
  const current = useRef<Content>(m.draft ?? (draw ? [] : ""));
  const dirty = useRef(false);
  useEffect(() => {
    if (!online) dirty.current = true;
  }, [online]);
  function update(value: Content) {
    current.current = value;
    dirty.current = true;
  }
  useEffect(() => {
    function flush() {
      if (dirty.current && online) {
        send("draft", { step: m.step, value: current.current }, true);
        dirty.current = false;
      }
    }
    const timer = setInterval(flush, 450);
    const last = setTimeout(flush, Math.max(0, m.remaining - 180));
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", flush);
    return () => {
      clearInterval(timer);
      clearTimeout(last);
      document.removeEventListener("visibilitychange", flush);
      window.removeEventListener("pagehide", flush);
    };
  }, [m.step, id, online]);
  return (
    <>
      {m.previous ? (
        Array.isArray(m.previous) ? (
          <Picture lines={m.previous} />
        ) : (
          <div className="tcPrompt">{m.previous}</div>
        )
      ) : m.number > 1 ? (
        <small>Aucun contenu reçu. Improvise !</small>
      ) : null}
      {draw ? (
        <Drawing
          initial={Array.isArray(m.draft) ? m.draft : []}
          onChange={update}
        />
      ) : (
        <label>
          {m.number === 1
            ? "Écris ta phrase de départ"
            : Array.isArray(m.previous)
              ? "Qu’est-ce que c’est ?"
              : "Écris ta version"}
          <textarea
            maxLength={60}
            rows={2}
            placeholder={m.number === 1 ? "Ta phrase" : "Ta description"}
            value={text}
            onChange={(e) => {
              set(e.target.value);
              update(e.target.value);
            }}
          />
          <small>{text.length}/60</small>
        </label>
      )}
      {m.number === 1 && (
        <button
          className="secondary"
          onClick={() => {
            const others = ideas.filter((x) => x !== text);
            const idea = others[Math.floor(Math.random() * others.length)];
            set(idea);
            update(idea);
          }}
        >
          <Lightbulb /> Donne-moi une idée
        </button>
      )}
      <button
        className="cta"
        disabled={!online}
        onClick={() => {
          dirty.current = false;
          send("submit", { step: m.step, value: current.current });
        }}
      >
        Valider
      </button>
    </>
  );
}
export function Remote(props: Pad) {
  const { match: m, id, host, send, canReplay } = props;
  const playing = m.players.some((p) => p.id === id);
  if (m.phase === "end")
    return (
      <div className="ipPad">
        <h2>Fin de partie !</h2>
        {host ? (
          <>
            <button
              className="cta"
              disabled={!canReplay}
              onClick={() => send("replay")}
            >
              Rejouer
            </button>
            {!canReplay && <small>Trois joueurs minimum</small>}
            <button className="secondary" onClick={() => send("back")}>
              Changer de jeu
            </button>
          </>
        ) : (
          <p>Regarde les prix sur le grand écran !</p>
        )}
      </div>
    );
  if (m.phase === "show" || m.phase === "compare")
    return (
      <div className="ipPad tcPad">
        <h2>
          Chaîne {m.chain! + 1}/{m.players.length}
        </h2>
        {host ? (
          <button
            className="cta"
            onClick={() => send("next", { step: m.step })}
          >
            Suivant <ArrowRight />
          </button>
        ) : playing && m.phase === "show" ? (
          <div className="tcReact">
            {["😂", "🔥"].map((emoji) => (
              <button
                key={emoji}
                disabled={m.reacted?.includes(emoji)}
                onClick={() => send("react", { step: m.step, emoji })}
              >
                {emoji}
              </button>
            ))}
          </div>
        ) : (
          <p>Regarde le grand écran !</p>
        )}
      </div>
    );
  if (!playing) return <p>Tu joueras à la prochaine partie.</p>;
  return (
    <div className="ipPad tcPad">
      <Clock key={"time" + m.step} match={m} buzz />
      {m.done.includes(id) ? (
        <h2>Envoyé !</h2>
      ) : (
        <Editor {...props} key={m.step} />
      )}
    </div>
  );
}
