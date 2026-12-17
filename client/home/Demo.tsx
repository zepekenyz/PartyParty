import { useEffect, useState } from "react";
import { Check, Play } from "lucide-react";
import { gameName } from "../../games/catalog";
import { sound } from "../sound";
const players = [
  { name: "Lina", avatar: "🦊", answer: "Deux", vote: 1 },
  { name: "Noé", avatar: "🐼", answer: "Cinq", vote: 2 },
  { name: "Jade", avatar: "🐸", answer: "Huit", vote: 1 },
  { name: "Sam", avatar: "👽", answer: "Un seul", vote: 0 },
];
// Une manche déterministe, jouée sans socket et sans charger la pioche du serveur.
const options = [
  players[2],
  { name: "La vérité", answer: "Trois" },
  players[0],
  players[3],
  players[1],
];
const scores = players
  .map((p) => ({
    ...p,
    score:
      (p.vote === 1 ? 1000 : 0) +
      500 * players.filter((v) => options[v.vote] === p).length,
  }))
  .sort((a, b) => b.score - a.score);
export function Demo() {
  const [step, advance] = useState(0);
  useEffect(() => {
    if (step === 15) {
      sound(true);
      return;
    }
    const timeout = setTimeout(
      () => advance((s) => s + 1),
      step >= 10 ? 1600 : 1000,
    );
    return () => clearTimeout(timeout);
  }, [step]);
  const title =
    step < 5
      ? "Chacun invente une réponse"
      : step < 10
        ? "Qui trouvera la vérité ?"
        : step < 14
          ? "Les bluffs se dévoilent"
          : step === 14
            ? "La vérité !"
            : "Classement";
  const revealed = [2, 4, 0, 3, 1].slice(0, Math.max(0, step - 9));
  return (
    <div className="ppDemo" aria-live="polite">
      <small>{gameName("le-menteur")} · Démo accélérée</small>
      <h2>{step === 15 ? title : "La pieuvre possède ___ cœurs."}</h2>
      {step !== 15 ? (
        <>
          <p>{title}</p>
          {step < 5 ? (
            <div className="ppActors">
              {players.map((p, i) => (
                <div key={p.name}>
                  <span>{p.avatar}</span>
                  {p.name}
                  <strong>
                    {step > i ? (
                      <>
                        <Check size={18} />
                        {p.answer}
                      </>
                    ) : (
                      "Écrit…"
                    )}
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="ppGuesses">
              {options.map((o, i) => (
                <div
                  key={o.answer}
                  className={
                    revealed.includes(i) ? (i === 1 ? "truth" : "lie") : ""
                  }
                >
                  {o.answer}
                  <span>
                    {step < 10
                      ? players
                          .slice(0, step - 5)
                          .filter((p) => p.vote === i)
                          .map((p) => p.avatar)
                      : revealed.includes(i)
                        ? o.name
                        : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
          <small>
            {step < 5
              ? "Chaque bonne réponse rapporte 1 000 points."
              : step < 10
                ? "Un vote sur ton bluff te rapporte 500 points."
                : step < 14
                  ? "Noé a cru Lina, et Sam a cru Jade."
                  : "Lina et Jade ont trouvé la vraie réponse."}
          </small>
        </>
      ) : (
        <>
          <div className="ppGuesses">
            {scores.map((p) => (
              <div key={p.name}>
                {p.avatar} {p.name}
                <span>{p.score.toLocaleString("fr-FR")} pts</span>
              </div>
            ))}
          </div>
          <button className="ppPrimary" onClick={() => advance(0)}>
            <Play /> Revoir la démo
          </button>
        </>
      )}
    </div>
  );
}
