import chrono from "../games/chrono-folie/server.js";
import codes from "../games/codes-secrets/server.js";
import carton from "../games/carton-rouge/server.js";
import village from "../games/village/server.js";
import exemple from "../games/exemple/server.js";
import menteur from "../games/le-menteur/server.js";
import imposteur from "../games/imposteur/server.js";
import ecrit from "../games/qui-a-ecrit/server.js";
import telephone from "../games/telephone-casse/server.js";
import { minimum } from "../games/catalog.js";
import { serialize, deserialize } from "node:v8";
import { deflateRawSync, inflateRawSync } from "node:zlib";

export const modules = {
  "chrono-folie": chrono,
  "codes-secrets": codes,
  "carton-rouge": carton,
  village,
  "telephone-casse": telephone,
  "qui-a-ecrit": ecrit,
  exemple,
  imposteur,
  "le-menteur": menteur,
};
// Entre deux actions, une salle n'est que des données. N'importe quelle instance peut la
// recharger, appliquer une action et l'enregistrer. Aucune n'en est propriétaire.
export const online = (p) => !!(p?.conn || p?.lost);
export const find = (r, id) => r.players.find((p) => p.id === id);
export const connected = (r) => r.players.filter(online).map((p) => p.id);

function launch(r, options) {
  return (modules[r.game] || exemple).start(
    r.roster,
    null,
    (id) => online(find(r, id)),
    options,
  );
}
export function pack({ live, v, ...r }) {
  // La sérialisation v8 conserve les Map, les Set et les références partagées.
  r.saved = live?.save?.();
  return deflateRawSync(serialize(r), { level: 1 }).toString("base64");
}
export function unpack({ v, data, drafts }) {
  const r = deserialize(inflateRawSync(Buffer.from(data, "base64")));
  r.v = v;
  if (r.roster) {
    // La partie neuve sert de coquille, son contenu est aussitôt remplacé.
    r.live = launch(r, r.group ? structuredClone(r.group) : r.options);
    r.live.load?.(r.saved);
    r.live.mergeDrafts?.(drafts);
  }
  return r;
}
export function attachTeam(r, p) {
  if (!r.live?.connect) return;
  p.queued = false;
  const { id, face, color, name } = p;
  r.live.connect({ id, face, color, name });
}
export function leaveGame(r, p) {
  p.away = p.lost ?? Date.now();
  p.conn = p.lost = null;
  r.live?.disconnect?.(p.id);
}
export function begin(r) {
  r.countDue = null;
  // Un départ explicite pendant le compte à rebours peut invalider le minimum.
  if (r.players.filter((x) => !x.queued).length < minimum(r.game)) {
    r.phase = "choice";
    for (const x of r.players) x.queued = false;
    return;
  }
  r.phase = "play";
  r.roster = r.players
    .filter((x) => !x.queued)
    .map(({ id, face, name, color }) => ({ id, face, name, color }));
  r.options =
    r.group ??
    {
      "carton-rouge": r.cartOptions,
      "qui-a-ecrit": r.themeOptions,
      village: r.settings,
    }[r.game];
  r.live = launch(r, r.options);
  if (r.group)
    for (const p of r.players) if (p.queued && online(p)) attachTeam(r, p);
}
export const RULES = 20000;
export function countdown(r) {
  r.phase = "count";
  r.count = 3;
  r.countDue = Date.now() + 1000;
}
export function end(r) {
  r.live = r.roster = r.options = r.countDue = null;
}
