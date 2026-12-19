import * as chrono from "../games/chrono-folie/views";
import * as codes from "../games/codes-secrets/views";
import { Setup, type Group } from "../games/equipes/views";
import { Timer, Radar } from "lucide-react";
import * as carton from "../games/carton-rouge/views";
import { Layers } from "lucide-react";
import * as village from "../games/village/views";
import { Moon } from "lucide-react";
import { SITE_NAME } from "../games/catalog";
import { isMuted, flipSound, sound, unlock } from "./sound";
import { useCues } from "./cues";
import { Panel, RulesBoard, RulesRemote } from "./Rules";
import { Confetti, EmoteBar, Floating, TimeBar, type Emote } from "./Fun";

import { useEffect, useState, type CSSProperties } from "react";
import { io } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import { motion } from "framer-motion";
import {
  Volume2,
  VolumeX,
  Crown,
  LogOut,
  Check,
  Gamepad2,
  Fingerprint,
  Drama,
  PenLine,
  PhoneCall,
  CircleHelp,
} from "lucide-react";
import { colors, faces, games, minimum } from "../games/catalog";
import * as telephone from "../games/telephone-casse/views";
import * as ecrit from "../games/qui-a-ecrit/views";
import * as imposteur from "../games/imposteur/views";
import * as menteur from "../games/le-menteur/views";
import * as exemple from "../games/exemple/views";
import "./ui.css";
import "./fun.css";

const art: Record<string, typeof Drama> = {
  masks: Drama,
  print: Fingerprint,
  messages: PenLine,
  phone: PhoneCall,
  moon: Moon,
  layers: Layers,
  timer: Timer,
  radar: Radar,
};

type Player = {
  name: string;
  id: string;
  face: string;
  color: string;
  wish?: string | null;
  online: boolean;
  queued?: boolean;
};
type Room = {
  group?: Group;
  cartOptions?: carton.Settings;
  themeOptions?: { theme: string };
  settings?: village.Settings;
  capacity: number;
  requests: { id: string; name: string }[];
  code: string;
  players: Player[];
  phase: string;
  host?: string;
  count: number;
  rulesMs?: number;
  game: string;
  url: string;
  match?:
    | chrono.Match
    | codes.Match
    | carton.Match
    | village.Match
    | menteur.Match
    | imposteur.Match
    | ecrit.Match
    | telephone.Match;
};
const pathCode = () =>
  (
    location.pathname.match(/^\/join\/([A-Za-z]{4})\/?$/)?.[1] ||
    new URLSearchParams(location.search).get("code")
  )?.toUpperCase();
const phone =
    location.pathname.startsWith("/join") ||
    (!sessionStorage.getItem("board") && !!localStorage.getItem("partyRoom")),
  socket = io({
    autoConnect: false,
    ...(location.protocol === "https:"
      ? {
          path: "/api/socket-io",
          addTrailingSlash: false,
          transports: ["websocket"],
        }
      : {}),
  });
const qr = pathCode();
const saved = localStorage.getItem("partyRoom") || "";
// "CODE:secret" de la dernière salle créée sur cet écran.
const ownerOf = (code?: string) => {
  const [room, key] = (localStorage.getItem("owner") || "").split(":");
  return room === code ? key : undefined;
};
function goHome() {
  sessionStorage.removeItem("board");
  location.replace("/");
}
let misses = 0;
export default function App({ create = false }: { create?: boolean }) {
  const [room, setRoom] = useState<Room>(),
    [id, identify] = useState(""),
    [code, setCode] = useState(qr || saved),
    [asking, ask] = useState(false),
    [name, setName] = useState(""),
    [face, setFace] = useState(faces[0]),
    [pick, setPick] = useState(""),
    [error, err] = useState(""),
    [online, connect] = useState(false),
    [mute, toggle] = useState(isMuted),
    [panel, open] = useState<"rules" | "quit" | null>(null),
    [emotes, float] = useState<Emote[]>([]);
  useCues(!phone, room?.match);
  const boardCode = !phone && room?.code;
  useEffect(() => {
    if (!boardCode || !navigator.wakeLock) return;
    let active = true,
      lock: WakeLockSentinel | undefined;
    async function keepAwake() {
      if (document.hidden || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (active) lock = next;
        else await next.release();
      } catch {
        /* Une TV peut refuser la veille prolongée. */
      }
    }
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release().catch(() => {});
    };
  }, [boardCode]);
  const players = room?.players || [],
    me = players.find((p) => p.id === id),
    host = !!me && room?.host === id,
    phase = room?.phase;
  const free = colors.filter((c) => !players.some((p) => p.color === c)),
    color = free.includes(pick) ? pick : free[0];
  // Au-delà de trois envies, un nombre suffit.
  const fans = (id: string) => {
    const faces = players.filter((p) => p.wish === id).map((p) => p.face);
    return faces.length > 3
      ? faces.slice(0, 2).join("") + " +" + (faces.length - 2)
      : faces.join("");
  };
  const min = minimum(room?.game);
  const present = players.filter((p) => p.online).length;
  const chosen = games.find((g) => g.id === room?.game);
  const playing = ["rules", "count", "play"].includes(phase || "");
  function reset(message = "") {
    identify("");
    setRoom(undefined);
    err(message);
    if (phone) {
      if (!pathCode() || pathCode() === localStorage.getItem("partyRoom"))
        localStorage.removeItem("partyRoom");
    } else {
      sessionStorage.removeItem("board");
      history.replaceState(null, "", "/");
    }
  }
  function restore(res: { code: string; token: string; id: string }) {
    connect(true);
    identify(res.id);
    history.replaceState(null, "", "/join/" + res.code);
    setCode(res.code);
    localStorage.setItem("seat" + res.code, res.token);
    localStorage.setItem("partyRoom", res.code);
    err("");
  }
  function send(type: string, data = {}, quiet = false) {
    if (!socket.connected) return;
    if (!quiet) err("");
    socket.emit(
      "cmd",
      { type, phone, ...data },
      (res: {
        error?: string;
        missing?: boolean;
        retry?: boolean;
        id: string;
        token: string;
        owner?: string;
        code: string;
      }) => {
        if (res.error) {
          if (quiet) return;
          // Une panne passagère ne doit pas effacer la place enregistrée.
          if (type === "resume" && (res.retry || (res.missing && misses < 4))) {
            if (!res.retry) misses++;
            connect(false);
            const transport = socket.id;
            window.setTimeout(() => {
              if (socket.id === transport) socket.disconnect().connect();
            }, 2500);
            return;
          }
          if (type === "resume" || type === "watch") {
            if (type === "resume") {
              connect(true);
              const old = (data as { code: string }).code;
              localStorage.removeItem("seat" + old);
              if (!location.pathname.startsWith("/join")) {
                localStorage.removeItem("partyRoom");
                location.reload();
                return;
              }
              send("watch", { code: old });
            }
            reset(quiet ? "" : res.error);
          } else err(res.error);
          return;
        }
        if (type === "recover") ask(true);
        if (type === "create") {
          sessionStorage.setItem("board", res.code);
          localStorage.setItem("owner", res.code + ":" + res.owner);
        }
        if (type === "leave") {
          localStorage.removeItem("seat" + code);
          reset();
          setCode("");
          history.replaceState(null, "", "/join");
        }
        if (res.id) {
          misses = 0;
          restore({
            ...res,
            code: res.code || (data as { code: string }).code,
          });
          if (type === "join") navigator.vibrate?.(80);
        }
      },
    );
  }
  useEffect(() => {
    let last: Room | undefined;
    let pending = create;
    let replaced = false;
    socket.on("state", (r: Room) => {
      if (last && r.players.length > last.players.length) sound(false);
      if (r.phase === "count" && last?.phase !== "count") {
        sound(true);
        if (phone) navigator.vibrate?.([100, 70, 150]);
      }
      if (
        r.match?.phase !== last?.match?.phase ||
        (r.match &&
          "step" in r.match &&
          r.match.step !==
            (last?.match && "step" in last.match ? last.match.step : null))
      )
        err("");
      if (!phone) {
        sessionStorage.setItem("board", r.code);
        if (location.search !== "?table=" + r.code)
          history.replaceState(null, "", "/?table=" + r.code);
        connect(true);
        err("");
      }
      last = r;
      setRoom(r);
    });
    socket.on("connect", () => {
      if (pending) {
        connect(true);
        pending = false;
        send("create");
        return;
      }
      const key = phone
        ? pathCode() || localStorage.getItem("partyRoom")
        : sessionStorage.getItem("board");
      if (!phone && key) {
        // Une tentative ratée ne doit pas détruire la dernière vue ni le code.
        const transport = socket.id;
        connect(false);
        socket
          .timeout(5000)
          .emit(
            "cmd",
            { type: "watch", code: key, phone: false },
            (timeout: Error | null, res: { error?: string }) => {
              if (socket.id !== transport) return;
              if (!timeout && !res?.error) {
                connect(true);
                err("");
                return;
              }
              err("Salle " + key + " introuvable. Nouvelle tentative…");
              window.setTimeout(() => {
                if (
                  socket.id === transport &&
                  sessionStorage.getItem("board") === key
                )
                  socket.disconnect().connect();
              }, 5000);
            },
          );
        return;
      }
      if (!key || !localStorage.getItem("seat" + key)) connect(true);
      if (key) {
        const token = phone && localStorage.getItem("seat" + key);
        send(token ? "resume" : "watch", { code: key, token });
      }
    });
    socket.on("disconnect", (reason) => {
      connect(false);
      ask(false);
      // Socket.io ne revient pas seul quand l'arrêt vient du serveur.
      if (reason === "io server disconnect" && !replaced)
        window.setTimeout(() => socket.connect(), 1000);
    });
    socket.on("recovery", (res) => {
      ask(false);
      if (res.error) err(res.error);
      else restore(res);
    });
    socket.on("connect_error", () => connect(false));
    socket.on("expired", (why?: { closed?: boolean }) => {
      if (!phone && last && ownerOf(last.code))
        localStorage.removeItem("owner");
      if (!why?.closed) return reset("Salle expirée.");
      if (!phone) return goHome();
      if (last) localStorage.removeItem("seat" + last.code);
      localStorage.removeItem("partyRoom");
      open(null);
      reset("La salle a été supprimée.");
      setCode("");
      history.replaceState(null, "", "/join");
    });
    let count = 0;
    socket.on("emote", ({ id, emoji }: { id: string; emoji: string }) => {
      const from = last?.players.find((p) => p.id === id);
      if (phone || !from || document.hidden) return;
      const key = ++count;
      const x = 6 + Math.random() * 84;
      float((list) => [
        ...list.slice(-14),
        { key, emoji, name: from.name, color: from.color, x },
      ]);
      window.setTimeout(
        () => float((list) => list.filter((e) => e.key !== key)),
        3300,
      );
    });
    socket.on("replaced", () => {
      replaced = true;
      socket.disconnect();
      connect(true);
      identify("");
      setRoom(undefined);
      err("Manette ouverte dans un autre onglet.");
    });
    // Une connexion peut sembler ouverte au réveil alors que le serveur l’a déjà fermée.
    function wake() {
      if (document.hidden || replaced) return;
      if (!socket.connected) {
        socket.connect();
        return;
      }
      const transport = socket.id;
      if (phone && localStorage.getItem("partyRoom")) connect(false);
      socket
        .timeout(4000)
        .emit(
          "cmd",
          { type: "sync" },
          (timeout: Error | null, res: { error?: string }) => {
            if (
              socket.id === transport &&
              !replaced &&
              (timeout ||
                (res?.error &&
                  (phone
                    ? localStorage.getItem("partyRoom")
                    : sessionStorage.getItem("board"))))
            )
              socket.disconnect().connect();
            else if (socket.id === transport) connect(true);
          },
        );
    }
    {
      window.addEventListener("pagehide", () => socket.disconnect());
      window.addEventListener("pageshow", wake);
      window.addEventListener("online", wake);
      document.addEventListener("visibilitychange", wake);
    }
    // Après un rechargement de la TV, le premier clic réactive le son.
    if (!phone) window.addEventListener("pointerdown", unlock, { once: true });
    socket.connect();
  }, []);
  useEffect(() => {
    if (
      !phone ||
      !id ||
      !["play", "count", "rules"].includes(phase || "") ||
      room?.match?.phase === "end"
    )
      return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Tu es en pleine partie, tu veux vraiment quitter ?";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase, id, room?.match?.phase]);
  // Observer les couleurs disponibles avant de réserver une place.
  useEffect(() => {
    if (
      phone &&
      !id &&
      online &&
      code.length === 4 &&
      room?.code !== code &&
      !localStorage.getItem("seat" + code)
    )
      send("watch", { code });
  }, [code, online, id]);
  const address =
    room &&
    (location.hostname === "localhost" || location.hostname === "127.0.0.1"
      ? room.url
      : location.origin) + "/join";
  const cards = (
    <div className="cards">
      {games.map((g) => {
        const Icon = art[g.art] ?? Drama;
        return (
          <button
            key={g.id}
            disabled={!me}
            aria-pressed={
              host || !phone ? room?.game === g.id : me?.wish === g.id
            }
            className={present < g.min || present > g.max ? "uiShort" : ""}
            style={{ "--accent": g.accent } as CSSProperties}
            onClick={() => send(host ? "select" : "wish", { game: g.id })}
          >
            <span aria-hidden>
              <Icon />
            </span>
            <div>
              {g.name}
              <small>
                {present < g.min
                  ? "Encore " +
                    (g.min - present) +
                    " joueur" +
                    (g.min - present > 1 ? "s" : "")
                  : g.min + "–" + g.max + " joueurs · " + g.time + " min"}
              </small>
            </div>
            {players.some((p) => p.wish === g.id) && (
              <em className="uiWish">{fans(g.id)}</em>
            )}
          </button>
        );
      })}
      {!phone && room && (
        <div className="vJoin">
          <QRCodeSVG size={240} value={address + "/" + room.code} />
          <small>{room.code}</small>
        </div>
      )}
    </div>
  );
  const back = (
    <button className="secondary" onClick={() => send("back")}>
      {phase === "choice" ? "Retour" : "Changer de jeu"}
    </button>
  );
  // Ne pas étaler douze places vides devant un petit groupe.
  const slots = Math.min(
    room?.capacity ?? 8,
    Math.max(8, 2 * Math.ceil((players.length + 1) / 2)),
  );
  const absent = players.find(
    (p) =>
      room?.code === code &&
      !p.online &&
      p.name.toLowerCase() === name.trim().normalize().toLowerCase(),
  );
  const request = room?.requests?.[0];
  // Pas de réactions là où elles trahiraient un secret ou gêneraient le jeu.
  const game = room?.match && "kind" in room.match ? room.match.kind : "";
  const canReact =
    phase === "lobby" ||
    (phase === "choice" && !host) ||
    (phase === "play" &&
      !!room?.match &&
      (room.match.phase === "end" ||
        ![
          "village",
          "carton-rouge",
          "codes-secrets",
          "telephone-casse",
        ].includes(game)));

  return (
    <main className={phone ? "phone" : "tv"}>
      <Atmosphere />
      <header>
        {phone && me ? (
          <strong className="uiMe" style={{ color: me.color }}>
            <span>{me.face}</span> {me.name} {host && <Crown />}
          </strong>
        ) : (
          <b>
            <Gamepad2 /> {SITE_NAME}
          </b>
        )}
        {phone ? (
          me && (
            <div className="uiTools">
              {room?.game && (
                <button
                  aria-label="Voir les règles"
                  onClick={() => open("rules")}
                >
                  <CircleHelp />
                </button>
              )}
              <button aria-label="Quitter" onClick={() => open("quit")}>
                <LogOut />
              </button>
            </div>
          )
        ) : (
          <div className="uiTools">
            <button
              aria-label={mute ? "Activer le son" : "Couper le son"}
              onClick={() => {
                toggle(flipSound());
              }}
            >
              {mute ? <VolumeX /> : <Volume2 />}
            </button>
            {room && (
              <button
                aria-label="Quitter la salle"
                onClick={() => open("quit")}
              >
                <LogOut />
              </button>
            )}
          </div>
        )}
      </header>
      {!phone && <Floating list={emotes} />}
      {!phone && room?.match && (
        <>
          <TimeBar match={room.match} />
          {room.match.phase === "end" && <Confetti />}
        </>
      )}
      {panel && room && (me || !phone) && (
        <Panel
          kind={panel}
          game={room?.game}
          host={host}
          playing={playing}
          board={!phone}
          canDelete={phone ? host : !!ownerOf(room.code)}
          leave={() => (phone ? send("leave") : goHome())}
          send={(type) =>
            send(
              type,
              type === "close" && !phone ? { owner: ownerOf(room.code) } : {},
            )
          }
          close={() => open(null)}
        />
      )}
      {(!online || error) && (
        <aside role="alert" onClick={() => err("")}>
          {online ? (
            error
          ) : !phone && error ? (
            <>
              {error}{" "}
              <a
                href="/"
                onClick={() => {
                  sessionStorage.removeItem("board");
                  localStorage.removeItem("owner");
                }}
              >
                Quitter
              </a>
            </>
          ) : (
            "Connexion en cours…"
          )}
        </aside>
      )}
      {request && (!phone || host) && (
        <div className="seatRequest" role="status">
          {request.name} demande à reprendre sa place.
          {host && (
            <div>
              <button onClick={() => send("deny", { id: request.id })}>
                Refuser
              </button>
              <button onClick={() => send("approve", { id: request.id })}>
                Valider
              </button>
            </div>
          )}
        </div>
      )}
      {!phone && phase !== "lobby" && (
        <div className="awayList">
          {players
            .filter((p) => !p.online)
            .map((p) => (
              <span key={p.id}>
                {p.face} {p.name} · Absent
              </span>
            ))}
        </div>
      )}
      {!phone ? (
        !room ? (
          <section>
            <p>{error || "Connexion à la salle…"}</p>
            <a
              className="secondary"
              href="/"
              onClick={() => sessionStorage.removeItem("board")}
            >
              Retour à l’accueil
            </a>
          </section>
        ) : phase === "lobby" ? (
          <section className="lobby">
            <div className="panel">
              <p>Scanne pour rejoindre</p>
              <QRCodeSVG size={256} value={address + "/" + room.code} />
              <strong>{address?.replace(/^https?:\/\//, "")}</strong>
              <small>CODE DE SALLE</small>
              <h2>{room.code}</h2>
            </div>
            <div>
              <h3>
                {players.length
                  ? "Joueurs · " + players.length
                  : "On attend les joueurs…"}
              </h3>
              <div className={"slots" + (slots > 8 ? " uiFull" : "")}>
                {Array.from({ length: slots }, (_, i) => {
                  const p = players[i];
                  return p ? (
                    <motion.article
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      key={p.id}
                      style={{
                        borderColor: p.color,
                        filter: p.online ? "" : "grayscale(1)",
                      }}
                    >
                      <span style={{ background: p.color }}>{p.face}</span>
                      <div>
                        {p.name}
                        {p.id === room.host && <Crown className="host" />}
                        <small>
                          {!p.online
                            ? "Absent"
                            : p.id === room.host
                              ? "Choisit les jeux"
                              : "Dans la partie"}
                        </small>
                      </div>
                    </motion.article>
                  ) : (
                    <article key={i}>＋ Place libre</article>
                  );
                })}
              </div>
              <p>
                {!players.length
                  ? "La première personne connectée choisit les jeux."
                  : players.length < 2
                    ? "Encore un joueur et c’est parti."
                    : (players.find((p) => p.id === room.host)?.name ??
                        "L’hôte") + " lance le choix du jeu sur son téléphone."}
              </p>
            </div>
          </section>
        ) : phase === "choice" ? (
          <section className="uiChoice">
            <h2>Quel jeu ce soir ?</h2>
            {cards}
            <p>
              {chosen ? (
                <>
                  <strong style={{ color: chosen.accent }}>
                    {chosen.name}
                  </strong>{" "}
                  · {chosen.pitch}
                </>
              ) : (
                "Touchez le jeu qui vous tente sur vos téléphones"
              )}
              <small>
                {present} joueur{present > 1 ? "s" : ""} ·{" "}
                {players.find((p) => p.id === room.host)?.name ?? "L’hôte"}{" "}
                choisit et lance la partie
              </small>
            </p>
          </section>
        ) : phase === "rules" ? (
          <RulesBoard id={room.game} ms={room.rulesMs ?? 0} />
        ) : phase === "count" ? (
          <section>
            <h3>Le jeu va commencer...</h3>
            <h1 key={room.count}>{room.count}</h1>
          </section>
        ) : (
          <section>
            {room.match ? (
              "kind" in room.match ? (
                room.match.kind === "chrono-folie" ? (
                  <chrono.Board m={room.match} />
                ) : room.match.kind === "codes-secrets" ? (
                  <codes.Board m={room.match} />
                ) : room.match.kind === "carton-rouge" ? (
                  <carton.Board m={room.match} code={room.code} />
                ) : room.match.kind === "village" ? (
                  <village.Board
                    match={room.match}
                    mute={mute}
                    code={room.code}
                  />
                ) : room.match.kind === "telephone-casse" ? (
                  <telephone.Board match={room.match} code={room.code} />
                ) : room.match.kind === "qui-a-ecrit" ? (
                  <ecrit.Board match={room.match} code={room.code} />
                ) : (
                  <imposteur.Board match={room.match} code={room.code} />
                )
              ) : (
                <menteur.Board match={room.match} code={room.code} />
              )
            ) : (
              <>
                <exemple.Board />
                <p>L’hôte change de jeu sur son téléphone</p>
              </>
            )}
          </section>
        )
      ) : !me ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (absent) send("recover", { id: absent.id });
            else send("join", { code, name, face, color, autoColor: !pick });
          }}
        >
          <h2>Rejoins la partie</h2>
          <label>
            Code de salle
            <input
              required
              autoComplete="off"
              placeholder="Ex. KZTP"
              maxLength={4}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""));
                setRoom(undefined);
                err("");
              }}
            />
          </label>
          <label>
            Pseudo
            <input
              required
              placeholder="Ton pseudo"
              maxLength={12}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {absent ? (
            <p>Tu es {absent.name} ?</p>
          ) : (
            <>
              <div>
                Avatar
                <div className="faces">
                  {faces.map((f) => (
                    <button
                      type="button"
                      key={f}
                      aria-pressed={face === f}
                      onClick={() => setFace(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                Couleur
                <div className="colors">
                  {colors.map((c, i) => (
                    <button
                      type="button"
                      aria-label={"Couleur " + (i + 1)}
                      key={c}
                      disabled={!free.includes(c)}
                      style={{ background: c }}
                      onClick={() => setPick(c)}
                    >
                      {color === c && <Check />}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          <button className="cta" disabled={!online || asking}>
            {asking
              ? "En attente de l’hôte…"
              : absent
                ? "Reprendre ma place"
                : "Rejoindre"}
          </button>
          <a className="uiHome" href="/#accueil">
            Voir le site
          </a>
        </form>
      ) : (
        <section
          className={"remote" + (playing ? " uiPlaying" : "")}
          inert={!online}
        >
          {phase === "rules" ? (
            <RulesRemote
              id={room!.game}
              ms={room?.rulesMs ?? 0}
              host={host}
              send={send}
            />
          ) : phase === "count" || phase === "play" ? (
            <>
              {room?.match ? (
                "kind" in room.match ? (
                  room.match.kind === "chrono-folie" ? (
                    <chrono.Remote
                      m={room.match}
                      id={id}
                      host={host}
                      send={send}
                    />
                  ) : room.match.kind === "codes-secrets" ? (
                    <codes.Remote
                      m={room.match}
                      id={id}
                      host={host}
                      send={send}
                    />
                  ) : room.match.kind === "carton-rouge" ? (
                    <carton.Remote
                      m={room.match}
                      id={me.id}
                      host={host}
                      send={send}
                    />
                  ) : room.match.kind === "village" ? (
                    <village.Remote
                      match={room.match}
                      id={me.id}
                      host={host}
                      send={send}
                    />
                  ) : room.match.kind === "telephone-casse" ? (
                    <telephone.Remote
                      online={online}
                      match={room.match}
                      id={me.id}
                      send={send}
                      host={host}
                      canReplay={players.filter((x) => x.online).length >= min}
                    />
                  ) : room.match.kind === "qui-a-ecrit" ? (
                    <ecrit.Remote
                      match={room.match}
                      id={me.id}
                      send={send}
                      host={host}
                      canReplay={players.filter((x) => x.online).length >= min}
                    />
                  ) : (
                    <imposteur.Remote
                      match={room.match}
                      id={me.id}
                      send={send}
                      host={host}
                      canReplay={players.filter((x) => x.online).length >= min}
                    />
                  )
                ) : (
                  <menteur.Remote
                    match={room.match}
                    id={me.id}
                    send={send}
                    host={host}
                    canReplay={players.filter((x) => x.online).length >= min}
                  />
                )
              ) : (
                <>
                  <exemple.Remote />
                  {host && phase === "play" && back}
                </>
              )}
            </>
          ) : (
            <>
              {host && phase === "choice" ? (
                <>
                  {cards}
                  {chosen && <p className="uiPitch">{chosen.pitch}</p>}
                  {room?.cartOptions && (
                    <carton.Config o={room.cartOptions} send={send} />
                  )}
                  {room?.themeOptions && (
                    <ecrit.Config theme={room.themeOptions.theme} send={send} />
                  )}
                  {room?.settings && (
                    <village.Config
                      n={players.filter((x) => x.online).length}
                      options={room.settings}
                      send={send}
                    />
                  )}
                </>
              ) : phase === "choice" ? (
                <>
                  <h2>Quel jeu te tente ?</h2>
                  {cards}
                  <p className="uiPitch">
                    {chosen
                      ? "Jeu choisi pour l’instant : " + chosen.name
                      : "Ton envie s’affiche sur la TV."}
                  </p>
                </>
              ) : (
                <div className="uiJoined">
                  <span>{me.face}</span>
                  <h2>{host ? "Tu es l’hôte !" : "Tu es dans la partie !"}</h2>
                  <p>
                    {!host
                      ? "Regarde la TV, ça va bientôt commencer."
                      : present < 2
                        ? "Fais scanner le QR code de la TV à tes amis."
                        : present + " joueurs sont là. C’est toi qui choisis."}
                  </p>
                  <p>Salle {room?.code}</p>
                </div>
              )}
              {room?.group && (
                <Setup
                  key={room.game}
                  group={room.group}
                  players={players}
                  host={host}
                  send={send}
                />
              )}
              {host &&
                (phase === "choice" ? (
                  <>
                    <button
                      className="cta"
                      disabled={
                        !chosen || present < min || present > chosen.max
                      }
                      onClick={() => send("start")}
                    >
                      Lancer la partie
                    </button>
                    <small>
                      {!room?.game
                        ? "Touche un jeu pour le choisir"
                        : present < min
                          ? "Il faut au moins " + min + " joueurs"
                          : chosen && present > chosen.max
                            ? chosen.max + " joueurs maximum"
                            : present + " joueurs, c’est bon !"}
                    </small>
                    {back}
                  </>
                ) : (
                  <button className="cta" onClick={() => send("choice")}>
                    Choisir un jeu
                  </button>
                ))}
            </>
          )}
        </section>
      )}
      {phone && me && online && canReact && <EmoteBar send={send} />}
    </main>
  );
}
function Atmosphere() {
  return (
    <div className="lights" aria-hidden>
      {["pink", "blue"].map((tone) => (
        <svg
          key={tone}
          className={tone}
          viewBox="-320 -320 640 640"
          fill="none"
          stroke="currentColor"
        >
          {Array.from({ length: 38 }, (_, n) => (
            <ellipse
              key={n}
              cx="0"
              cy="0"
              rx={290 - n * 2}
              ry={122 + n * 1.4}
              transform={"rotate(" + (n * 2.35 - 45) + ")"}
              strokeWidth={n % 6 === 0 ? 2 : 1.2}
            />
          ))}
        </svg>
      ))}
    </div>
  );
}
