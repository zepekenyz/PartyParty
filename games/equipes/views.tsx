import { useEffect, useState } from "react";
import "./teams.css";
export type Player = { name: string; id: string; face: string };
export type Team = { name: string; ids: string[]; score: number };
export type Group = {
  chrono: boolean;
  teams: (Team & { spy: string })[];
  size: number;
  seconds: number;
  personal: boolean;
  noises: boolean;
  categories: number[];
  labels: string[];
  mine: string[];
  manual: boolean;
  timer: boolean;
};
export type Send = (type: string, data?: object) => void;
export type RemoteProps<T> = { m: T; id: string; send: Send; host: boolean };
export const colors = ["#ff70a9", "#51ecff", "#c0ff38", "#ffbd50"];
export function Clock({ ms, warn = false }: { ms: number; warn?: boolean }) {
  const [s, set] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    const end = Date.now() + ms;
    let previous = Math.ceil(ms / 1000);
    const tick = () => {
      const v = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (warn && v <= 5 && previous > 5) navigator.vibrate?.([60, 60, 60]);
      previous = v;
      set(v);
    };
    tick();
    const t = setInterval(tick, 120);
    return () => clearInterval(t);
  }, [ms, warn]);
  return (
    <span className={"tmClock " + (s <= 5 ? "tmHot" : s < 11 ? "tmFast" : "")}>
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}
export function Setup({
  group: g,
  host,
  players,
  send,
}: {
  group: Group;
  host: boolean;
  players: Player[];
  send: Send;
}) {
  const change = (key: string, value: unknown, index?: number) =>
    send("teams", { key, value, index });
  const [words, set] = useState(g.mine);
  const player = (id: string) => players.find((x) => x.id === id);
  const toggle = (
    k: "personal" | "noises" | "manual" | "timer",
    label: string,
  ) => (
    <label>
      {label}
      <input type="checkbox" checked={g[k]} onChange={() => change(k, !g[k])} />
    </label>
  );
  return (
    <div className="tmSetup">
      <details className="vConfig">
        <summary>
          {host ? "Réglages et équipes" : "Voir les équipes"} · {g.teams.length}{" "}
          équipes
        </summary>
        {host && (
          <>
            {g.chrono ? (
              <>
                <label>
                  Équipes
                  <select
                    value={g.teams.length}
                    onChange={(e) => change("balance", +e.target.value)}
                  >
                    {[2, 3, 4].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Cartes
                  <select
                    value={g.size}
                    onChange={(e) => change("size", +e.target.value)}
                  >
                    {[30, 40, 50].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Secondes par tour
                  <select
                    value={g.seconds}
                    onChange={(e) => change("seconds", +e.target.value)}
                  >
                    {[30, 45, 60].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
                {toggle("noises", "Bruitages au lieu du mime")}
                {toggle("personal", "Ajoutez vos propres cartes")}
                <strong>Catégories</strong>
                {g.labels.map((x, i) => (
                  <label key={x}>
                    {x}
                    <input
                      type="checkbox"
                      checked={g.categories.includes(i)}
                      onChange={() =>
                        change(
                          "categories",
                          g.categories.includes(i)
                            ? g.categories.filter((y) => y !== i)
                            : [...g.categories, i],
                        )
                      }
                    />
                  </label>
                ))}
              </>
            ) : (
              <>
                {toggle("timer", "Minuteur · 90 s puis 120 s")}
                <label>
                  Validation
                  <select
                    value={+g.manual}
                    onChange={(e) => change("manual", e.target.value === "1")}
                  >
                    <option value="0">Majorité</option>
                    <option value="1">Chacun peut valider</option>
                  </select>
                </label>
              </>
            )}
            <button
              className="secondary"
              onClick={() => change("balance", g.teams.length)}
            >
              Rééquilibrer au hasard
            </button>
          </>
        )}
        {g.teams.map((t, i) => (
          <div key={i} className="tmGroup">
            <strong style={{ color: colors[i] }}>
              {t.name} · {t.ids.length}
            </strong>
            {host &&
              (g.chrono ? (
                <input
                  className="tmName"
                  aria-label="Nom de l’équipe"
                  key={t.name}
                  defaultValue={t.name}
                  maxLength={26}
                  onBlur={(e) => change("name", e.target.value, i)}
                />
              ) : (
                <label>
                  Espion
                  <select
                    value={t.spy}
                    onChange={(e) => change("spy", e.target.value, i)}
                  >
                    <option value="">Au hasard</option>
                    {t.ids.map((id) => (
                      <option key={id} value={id}>
                        {player(id)?.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            {t.ids.map((id) => (
              <label key={id}>
                {player(id)?.face} {player(id)?.name}
                {host && (
                  <select
                    aria-label={"Équipe de " + player(id)?.name}
                    value={i}
                    onChange={(e) => change("move", id, +e.target.value)}
                  >
                    {g.teams.map((x, j) => (
                      <option key={j} value={j}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            ))}
          </div>
        ))}
      </details>
      {g.teams.some((t) => t.ids.length < 2) && (
        <small>Il faut deux joueurs minimum par équipe.</small>
      )}
      {g.chrono && g.personal && (
        <details className="vConfig">
          <summary>Mes cartes · {g.mine.length}/3</summary>
          {[0, 1, 2].map((i) => (
            <input
              key={i}
              className="tmName"
              placeholder={"Mot ou nom " + (i + 1)}
              value={words[i] || ""}
              maxLength={48}
              onChange={(e) =>
                set(
                  [0, 1, 2].map((j) =>
                    i === j ? e.target.value : words[j] || "",
                  ),
                )
              }
            />
          ))}
          <button className="secondary" onClick={() => change("custom", words)}>
            Enregistrer mes cartes
          </button>
        </details>
      )}
    </div>
  );
}
