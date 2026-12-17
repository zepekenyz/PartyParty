import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import { motion } from "framer-motion";
import {
  Volume2,
  VolumeX,
  Play,
  Users,
  Smartphone,
  Crown,
  LogOut,
  Check,
  Gamepad2,
  Fingerprint,
  Drama,
  PenLine,
  PhoneCall,
} from "lucide-react";
import { colors, faces, games, minimum } from "../games/catalog";
import * as telephone from "../games/telephone-casse/views";
import * as ecrit from "../games/qui-a-ecrit/views";
import * as imposteur from "../games/imposteur/views";
import * as menteur from "../games/le-menteur/views";
import * as exemple from "../games/exemple/views";
import "@fontsource/archivo-black/400.css";
import "@fontsource-variable/inter/index.css";
import "./style.css";
type Player = {
  name: string;
  id: string;
  face: string;
  color: string;
  ready: boolean;
  online: boolean;
  queued?: boolean;
};
type Room = {
  code: string;
  players: Player[];
  phase: string;
  host?: string;
  count: number;
  game: string;
  url: string;
  match?: menteur.Match | imposteur.Match | ecrit.Match | telephone.Match;
};
const phone = location.pathname === "/join",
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
const qr = new URLSearchParams(location.search).get("code")?.toUpperCase();
const saved = localStorage.getItem("partyRoom") || "";
let audio: AudioContext | undefined,
  muted = false;
function sound(start: boolean) {
  if (phone || muted || !audio) return;
  const ctx = audio;
  (start ? [392, 494, 587, 784] : [523, 784]).forEach((hz, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * 0.09;
    osc.frequency.value = hz;
    osc.connect(gain).connect(ctx.destination);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.start(t);
    osc.stop(t + 0.23);
  });
}
function App() {
  const [room, setRoom] = useState<Room>(),
    [id, identify] = useState(""),
    [code, setCode] = useState(qr || saved),
    [name, setName] = useState(""),
    [face, setFace] = useState(faces[0]),
    [pick, setPick] = useState(""),
    [error, err] = useState(""),
    [online, connect] = useState(false),
    [mute, toggle] = useState(false);
  const players = room?.players || [],
    me = players.find((p) => p.id === id),
    host = !!me && room?.host === id,
    phase = room?.phase;
  const free = colors.filter((c) => !players.some((p) => p.color === c)),
    color = free.includes(pick) ? pick : free[0];
  const min = minimum(room?.game);
  function reset(message = "") {
    identify("");
    setRoom(undefined);
    err(message);
    if (phone) localStorage.removeItem("partyRoom");
    else sessionStorage.removeItem("board");
  }
  function send(type: string, data = {}, quiet = false) {
    if (!socket.connected) return;
    if (!quiet) err("");
    socket.emit(
      "cmd",
      { type, phone, ...data },
      (res: { error?: string; id: string; token: string; code: string }) => {
        if (res.error) {
          if (quiet) return;
          if (type === "resume" || type === "watch") {
            if (type === "resume") {
              const old = (data as { code: string }).code;
              localStorage.removeItem("seat" + old);
              send("watch", { code: old });
            }
            reset(quiet ? "" : res.error);
          } else err(res.error);
          return;
        }
        if (type === "create") sessionStorage.setItem("board", res.code);
        if (type === "leave") {
          localStorage.removeItem("seat" + code);
          reset();
          setCode("");
          history.replaceState(null, "", "/join");
        }
        if (res.id) {
          identify(res.id);
          const key = (data as { code: string }).code;
          history.replaceState(null, "", "/join?code=" + key);
          setCode(key);
          localStorage.setItem("partyRoom", key);
          localStorage.setItem("seat" + key, res.token);
          if (type === "join") navigator.vibrate?.(80);
        }
      },
    );
  }
  useEffect(() => {
    let last: Room | undefined;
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
      last = r;
      setRoom(r);
    });
    socket.on("connect", () => {
      connect(true);
      const key = phone
        ? new URLSearchParams(location.search).get("code")?.toUpperCase() ||
          localStorage.getItem("partyRoom")
        : sessionStorage.getItem("board");
      if (key) {
        const token = phone && localStorage.getItem("seat" + key);
        send(token ? "resume" : "watch", { code: key, token });
      }
    });
    socket.on("disconnect", () => connect(false));
    socket.on("expired", () => reset("Salle expirée."));
    socket.on("replaced", () => {
      identify("");
      setRoom(undefined);
      err("Manette ouverte dans un autre onglet.");
    });
    socket.connect();
  }, []);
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
  function unlock() {
    if (window.AudioContext) {
      audio ??= new AudioContext();
      void audio.resume();
    }
  }
  const cards = (
    <div className="cards">
      {games.map((g, i) => (
        <button
          key={g.id}
          disabled={!host}
          aria-pressed={room?.game === g.id}
          onClick={() => send("select", { game: g.id })}
        >
          <span aria-hidden>
            {[<Fingerprint />, <Drama />, <PenLine />, <PhoneCall />][i] ??
              g.icon}
          </span>
          <div>
            {g.name}
            <small>
              {g.min ?? 2}–8 joueurs · {g.time} min
            </small>
          </div>
        </button>
      ))}
    </div>
  );
  const back = (
    <button className="secondary" onClick={() => send("back")}>
      Retour au lobby
    </button>
  );
  const ready =
    players.length >= min && players.every((p) => p.ready && p.online);
  const address =
    room &&
    (location.hostname === "localhost" || location.hostname === "127.0.0.1"
      ? room.url
      : location.origin) + "/join";
  return (
    <main className={phone ? "phone" : "tv"}>
      <Atmosphere />
      <header>
        <b>
          <Gamepad2 />{" "}
          {room && !phone
            ? "PartyParty"
            : phone
              ? "Manette"
              : "Soirée multijoueur"}
        </b>
        {phone ? (
          me && (
            <button aria-label="Quitter" onClick={() => send("leave")}>
              <LogOut />
            </button>
          )
        ) : (
          <button
            aria-label={mute ? "Activer le son" : "Couper le son"}
            onClick={() => {
              unlock();
              muted = !muted;
              toggle(muted);
            }}
          >
            {mute ? <VolumeX /> : <Volume2 />}
          </button>
        )}
      </header>
      {(!online || error) && (
        <aside role="alert" onClick={() => err("")}>
          {online ? error : "Connexion en cours…"}
        </aside>
      )}
      {!phone ? (
        !room ? (
          <section className="welcome">
            <h1>
              PARTY<em>PARTY</em>
            </h1>
            <p>Un écran, vos téléphones et une soirée entre amis.</p>
            <button
              className="cta"
              disabled={!online}
              onClick={() => {
                unlock();
                send("create");
              }}
            >
              <Play fill="currentColor" />
              Créer une partie
            </button>
            <footer>
              <Users /> 2 à 8 joueurs <span>•</span>
              <Smartphone /> Sans installation
            </footer>
          </section>
        ) : phase === "lobby" ? (
          <section className="lobby">
            <div className="panel">
              <p>Scanne pour rejoindre</p>
              <QRCodeSVG size={256} value={address + "?code=" + room.code} />
              <strong>{address?.replace(/^https?:\/\//, "")}</strong>
              <small>CODE DE SALLE</small>
              <h2>{room.code}</h2>
            </div>
            <div>
              <h3>Joueurs · {players.length}/8</h3>
              <div className="slots">
                {Array.from({ length: 8 }, (_, i) => {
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
                          {!p.online ? (
                            "Déconnecté"
                          ) : p.ready ? (
                            <span className="ready">✓ Prêt</span>
                          ) : (
                            "Pas prêt"
                          )}
                        </small>
                      </div>
                    </motion.article>
                  ) : (
                    <article key={i}>＋ Place libre</article>
                  );
                })}
              </div>
              <p>
                {players.length < 2
                  ? "2 joueurs minimum"
                  : "L’hôte choisit le jeu sur son téléphone."}
              </p>
            </div>
          </section>
        ) : phase === "choice" ? (
          <section>
            <h2>Quel jeu ce soir ?</h2>
            {cards}
            <p>L’hôte choisit sur son téléphone</p>
          </section>
        ) : phase === "count" ? (
          <section>
            <h3>Le jeu va commencer...</h3>
            <h1 key={room.count}>{room.count}</h1>
          </section>
        ) : (
          <section>
            {room.match ? (
              "kind" in room.match ? (
                room.match.kind === "telephone-casse" ? (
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
                <p>Retour au lobby depuis le téléphone de l’hôte</p>
              </>
            )}
          </section>
        )
      ) : !me ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send("join", { code, name, face, color, autoColor: !pick });
          }}
        >
          <h2>Rejoins la partie</h2>
          <label>
            Code de salle
            <input
              required
              autoComplete="off"
              placeholder="KZTP"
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
          <button className="cta" disabled={!online}>
            Rejoindre
          </button>
        </form>
      ) : (
        <section className="remote">
          <h3
            hidden={room?.match?.phase === "reveal"}
            style={{ color: me.color }}
          >
            {me.face} {me.name} {host && <Crown />}
          </h3>
          {phase === "count" || phase === "play" ? (
            <>
              {room?.match ? (
                "kind" in room.match ? (
                  room.match.kind === "telephone-casse" ? (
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
                cards
              ) : (
                <div>
                  <h2>{room?.code}</h2>
                  <p>
                    {players.filter((p) => p.ready).length}/{players.length}{" "}
                    prêts · {min} à 8 joueurs
                  </p>
                  {!host && <p>En attente de l’hôte…</p>}
                </div>
              )}
              <button
                className={me.ready ? "secondary" : "cta"}
                onClick={() => send("ready")}
              >
                {me.ready ? "✓ Prêt · Annuler" : "Je suis prêt"}
              </button>
              {host &&
                (phase === "choice" ? (
                  <>
                    <button
                      className="cta"
                      disabled={!ready || !room?.game}
                      onClick={() => send("start")}
                    >
                      Lancer la partie
                    </button>
                    <small>
                      {!room?.game
                        ? "Sélectionne un jeu"
                        : !ready
                          ? "Minimum " + min + " joueurs, tous prêts"
                          : "Tout le monde est prêt !"}
                    </small>
                    {back}
                  </>
                ) : (
                  <button className="secondary" onClick={() => send("choice")}>
                    Choisir un jeu
                  </button>
                ))}
            </>
          )}
        </section>
      )}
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
createRoot(document.getElementById("root")!).render(<App />);
