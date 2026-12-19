import * as groups from "../games/equipes/server.js";
import {
  defaults as cartDefaults,
  valid as cartValid,
} from "../games/carton-rouge/rules.js";
import { defaults, valid, deck } from "../games/village/rules.js";
import {
  defaults as themeDefaults,
  valid as themeValid,
} from "../games/qui-a-ecrit/rules.js";
import { randomUUID } from "node:crypto";
import { games, maximum, minimum } from "../games/catalog.js";
import { RULES, connected, countdown, end, find, online } from "./state.js";
const actions = [
  "found",
  "passWord",
  "fault",
  "contest",
  "judge",
  "hint",
  "propose",
  "endTurn",
  "hold",
  "confirm",
  "replaceSpy",
  "playCard",
  "draw",
  "carton",
  "report",
  "pick",
  "save",
  "brew",
  "chat",
  "submit",
  "next",
  "react",
  "vote",
  "favorite",
  "answer",
  "clue",
  "guess",
  "skip",
];

// Modifie l'état de la salle r ou renseigne out.error. Peut être rejouée en cas de conflit :
// aucun effet en dehors de r et de out.
export function command(r, { sid, instance, id, phone }, a, out, seats) {
  const fail = (error) => {
    out.error = error;
  };
  const p = find(r, id),
    isHost = !!p && id === r.host;
  if (a.type === "teams" && r.group && r.phase === "choice" && p) {
    const error = groups.configuration(r.group, a, id, isHost, connected(r));
    return error && fail(error);
  }
  if (a.type === "recover") {
    const target = find(r, a.id);
    if (
      p ||
      !phone ||
      !target ||
      online(target) ||
      r.requests.some((x) => x.sid === sid || x.target === target.id)
    )
      return fail("Place indisponible ou demande déjà en cours.");
    r.requests.push({
      id: randomUUID(),
      sid,
      instance,
      target: target.id,
      time: Date.now(),
    });
    return;
  }
  if (a.type === "approve" || a.type === "deny") {
    const q = r.requests.find((x) => x.id === a.id),
      target = q && find(r, q.target);
    if (!isHost || !target || online(target))
      return fail("Demande non autorisée ou expirée.");
    if (a.type === "deny")
      return seats.dismiss(r, q, out, "Reprise refusée par l’hôte.");
    // Invalider le secret de l'ancien navigateur avant toute diffusion.
    target.token = randomUUID();
    out.directs.push({
      instance: q.instance,
      sid: q.sid,
      event: "recovery",
      payload: seats.bind(r, target, q.sid, q.instance, out),
      seat: { code: r.code, id: target.id },
    });
    return;
  }
  if (actions.includes(a.type)) {
    if (
      !p ||
      !r.live?.act ||
      (p.queued &&
        !(r.game === "telephone-casse" && a.type === "next" && isHost))
    )
      return fail("Tu ne participes pas à cette manche.");
    const error = r.live.act(id, a, isHost);
    if (error) return fail(error);
    const privateView = r.game === "village" ? r.live.view(id) : null;
    if (
      privateView &&
      ["wolf", "witch", "seer", "cupid"].includes(privateView.phase)
    )
      out.only =
        privateView.phase === "wolf" && privateView.pack
          ? privateView.pack
          : [id];
    return;
  }
  const present = connected(r).length;
  if (["start", "replay"].includes(a.type) && present < minimum(r.game))
    return fail("Il faut au moins " + minimum(r.game) + " joueurs connectés.");
  const waiting = ["choice", "lobby"].includes(r.phase);
  // Chacun peut montrer le jeu dont il a envie. L'hôte garde le dernier mot.
  if (a.type === "wish" && p && waiting) {
    if (!games.some((g) => g.id === a.game)) return fail("Jeu inconnu.");
    p.wish = p.wish === a.game ? null : a.game;
    return;
  }
  // L’autorité et les conditions de départ sont vérifiées à chaque commande.
  if (!isHost) return fail("Seul l’hôte peut faire ça.");
  if (
    a.type === "settings" &&
    r.phase === "choice" &&
    r.game === "carton-rouge"
  ) {
    if (!cartValid(a.options)) return fail("Réglages invalides.");
    r.cartOptions = Object.fromEntries(
      Object.keys(cartDefaults).map((k) => [k, a.options[k]]),
    );
  } else if (
    a.type === "settings" &&
    r.phase === "choice" &&
    r.game === "village"
  ) {
    if (!valid(a.options)) return fail("Réglages invalides.");
    r.settings = Object.fromEntries(
      Object.keys(defaults).map((k) => [k, a.options[k]]),
    );
  } else if (
    a.type === "settings" &&
    r.phase === "choice" &&
    r.game === "qui-a-ecrit"
  ) {
    if (!themeValid(a.options)) return fail("Réglages invalides.");
    r.themeOptions = { ...themeDefaults, theme: a.options.theme };
  } else if (a.type === "choice" && waiting) r.phase = "choice";
  else if (
    a.type === "select" &&
    r.phase === "choice" &&
    games.some((g) => g.id === a.game)
  ) {
    if (present > maximum(a.game))
      return fail(
        "Ce jeu accepte au maximum " + maximum(a.game) + " joueurs connectés.",
      );
    if (a.game !== r.game)
      r.group = ["chrono-folie", "codes-secrets"].includes(a.game)
        ? groups.create(a.game, connected(r))
        : null;
    r.game = a.game;
  } else if (
    a.type === "back" &&
    ["choice", "rules", "count", "play"].includes(r.phase)
  ) {
    // Après une partie, l'hôte choisit directement la suivante.
    r.phase = waiting ? "lobby" : "choice";
    for (const x of r.players) x.queued = false;
    r.group = null;
    r.game = null;
    end(r);
  } else if (
    (a.type === "replay" && r.live?.finished) ||
    (a.type === "start" && r.phase === "choice" && r.game)
  ) {
    if (
      r.group &&
      !groups.prepare(
        r.group,
        connected(r),
        a.type === "replay",
        a.mix === true,
      )
    )
      return fail(
        "Il faut au moins deux joueurs connectés dans chaque équipe.",
      );
    if (present > maximum(r.game)) return fail("Trop de joueurs pour ce jeu.");
    if (r.game === "village" && deck(present, r.settings).length > present)
      return fail(
        "Retire des rôles ou change de jeu pour modifier la composition.",
      );
    end(r);
    for (const x of r.players) {
      x.queued = !online(x);
      x.wish = null;
    }
    // Une revanche n'a pas besoin de réexpliquer le jeu.
    if (a.type === "replay") countdown(r);
    else {
      r.phase = "rules";
      r.countDue = Date.now() + RULES;
    }
  } else if (a.type === "go" && r.phase === "rules") countdown(r);
  else return fail("Action impossible. Choisis d’abord un jeu.");
}
