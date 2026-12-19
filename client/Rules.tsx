import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { games } from "../games/catalog";
import { icons, names, tips } from "../games/village/roles";

type Send = (type: string, data?: object) => void;
const find = (id?: string) => games.find((g) => g.id === id);
function Steps({ id }: { id: string }) {
  return (
    <ol className="ruSteps">
      {find(id)?.rules?.map(([icon, text]) => (
        <li key={text}>
          <span aria-hidden>{icon}</span>
          {text}
        </li>
      ))}
    </ol>
  );
}
function Countdown({ ms }: { ms: number }) {
  const [s, set] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    const end = performance.now() + ms;
    const tick = () =>
      set(Math.max(0, Math.ceil((end - performance.now()) / 1000)));
    tick();
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
  }, [ms]);
  return <>Début dans {s} s</>;
}
export function RulesBoard({ id, ms }: { id: string; ms: number }) {
  const g = find(id);
  return (
    <section className="ruBoard">
      <small>Comment jouer</small>
      <h2 style={{ color: g?.accent }}>{g?.name}</h2>
      <Steps id={id} />
      <p>
        <Countdown ms={ms} /> · L’hôte peut commencer tout de suite
      </p>
    </section>
  );
}
export function RulesRemote({
  id,
  ms,
  host,
  send,
}: {
  id: string;
  ms: number;
  host: boolean;
  send: Send;
}) {
  return (
    <div className="ruRemote">
      <h2>{find(id)?.name}</h2>
      <Steps id={id} />
      {host ? (
        <>
          <button className="cta" onClick={() => send("go")}>
            C’est parti !
          </button>
          <button className="secondary" onClick={() => send("back")}>
            Changer de jeu
          </button>
        </>
      ) : (
        <p>
          <Countdown ms={ms} />
        </p>
      )}
    </div>
  );
}
export function Panel({
  kind,
  game,
  host,
  playing,
  board = false,
  canDelete,
  leave,
  send,
  close,
}: {
  kind: "rules" | "quit";
  game?: string;
  host: boolean;
  playing: boolean;
  board?: boolean;
  canDelete: boolean;
  leave: () => void;
  send: Send;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [sure, confirm] = useState(false);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const choose = (type: string) => {
    close();
    send(type);
  };
  return (
    <dialog
      ref={ref}
      className="ruPanel"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <button className="ruClose" aria-label="Fermer" onClick={close}>
          <X />
        </button>
        {kind === "rules" ? (
          <>
            <h2>{find(game)?.name ?? "Les règles"}</h2>
            {game ? (
              <Steps id={game} />
            ) : (
              <p>Choisissez un jeu pour voir ses règles.</p>
            )}
            {game === "village" && (
              <dl className="ruRoles">
                {(Object.keys(names) as (keyof typeof names)[]).map((r) => (
                  <div key={r}>
                    <dt>
                      {icons[r]} {names[r]}
                    </dt>
                    <dd>{tips[r]}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        ) : (
          <>
            <h2>{playing ? "Partie en cours" : "Quitter la salle ?"}</h2>
            {playing && host && (
              <>
                <button className="ruStop" onClick={() => choose("back")}>
                  Arrêter la partie
                </button>
                <small>
                  Tout le monde revient au choix du jeu. Les points sont perdus.
                </small>
              </>
            )}
            <button
              className="secondary"
              onClick={() => {
                close();
                leave();
              }}
            >
              {board ? "Quitter sans supprimer" : "Quitter la salle"}
            </button>
            {canDelete && (
              <button
                className={sure ? "ruStop" : "secondary"}
                onClick={() => (sure ? choose("close") : confirm(true))}
              >
                {sure
                  ? "Oui, supprimer pour tout le monde"
                  : "Supprimer la salle"}
              </button>
            )}
            {sure && (
              <small>
                Tous les joueurs seront déconnectés et le code ne marchera plus.
              </small>
            )}
            <button className="secondary" onClick={close}>
              {playing ? "Continuer à jouer" : "Rester"}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
