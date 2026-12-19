import { randomInt, randomUUID } from "node:crypto";
import { alarm } from "../shared/alarm.js";
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    let j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const clean = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]/g, "");
export function smallest(teams) {
  return teams.reduce((a, b) => (a.ids.length <= b.ids.length ? a : b));
}
export const member = (teams, id) => teams.findIndex((t) => t.ids.includes(id));
export const categories = [
  "Famille",
  "Célébrités",
  "Personnages et films",
  "Objets du quotidien",
  "Expressions françaises",
  "Culture internet",
];
export function create(game, ids) {
  const chrono = game === "chrono-folie";
  const names = chrono
    ? shuffle([
        "Les Pingouins Vénères",
        "Les Radis Cosmiques",
        "Les Lamas Pressés",
        "Les Pizzas Ninja",
        "Les Koalas Disco",
        "Les Chaussettes Sauvages",
      ])
    : ["Rose", "Cyan"];
  const s = {
    chrono,
    teams: [],
    names,
    seconds: 30,
    size: 40,
    noises: false,
    personal: false,
    categories: [0],
    custom: {},
    timer: false,
    manual: false,
  };
  balance(s, ids, 2);
  return s;
}
function balance(s, ids, n) {
  s.teams = Array.from({ length: n }, (_, i) => ({
    name: s.teams[i]?.name || s.names[i],
    ids: [],
    spy: "",
  }));
  for (const id of shuffle(ids)) smallest(s.teams).ids.push(id);
}
export function sync(s, ids) {
  for (const t of s.teams) {
    t.ids = t.ids.filter((x) => ids.includes(x));
    if (!t.ids.includes(t.spy)) t.spy = "";
  }
  for (const id of ids)
    if (member(s.teams, id) < 0) smallest(s.teams).ids.push(id);
}
export function configuration(s, a, id, host, ids) {
  const bad = "Réglage invalide.";
  if (a.key === "custom" && s.chrono && s.personal) {
    if (
      !Array.isArray(a.value) ||
      a.value.length > 3 ||
      a.value.some((x) => typeof x !== "string" || x.length > 48)
    )
      return bad;
    s.custom[id] = a.value.map((x) => x.trim()).filter((x) => clean(x));
    return;
  }
  if (!host) return "Seul l’hôte peut modifier les équipes.";
  const t = s.teams[a.index],
    v = a.value;
  if (a.key === "balance" && [2, 3, 4].includes(v) && (s.chrono || v === 2))
    balance(s, ids, v);
  else if (a.key === "move" && t?.ids && ids.includes(v)) {
    for (const team of s.teams) {
      team.ids = team.ids.filter((x) => x !== v);
      if (team.spy === v) team.spy = "";
    }
    t.ids.push(v);
  } else if (
    !s.chrono &&
    a.key === "spy" &&
    t?.ids &&
    (v === "" || t.ids.includes(v))
  )
    t.spy = v;
  else if (
    s.chrono &&
    a.key === "name" &&
    t?.ids &&
    typeof v === "string" &&
    v.trim() &&
    v.length <= 26
  )
    t.name = v.trim();
  else if (
    s.chrono &&
    a.key === "categories" &&
    Array.isArray(v) &&
    v.length &&
    v.every((x) => Number.isInteger(x) && categories[x])
  )
    s.categories = [...new Set(v)];
  else if (s.chrono && a.key === "size" && [30, 40, 50].includes(v)) s.size = v;
  else if (s.chrono && a.key === "seconds" && [30, 45, 60].includes(v))
    s.seconds = v;
  else if (
    (s.chrono ? ["personal", "noises"] : ["timer", "manual"]).includes(a.key) &&
    typeof v === "boolean"
  )
    s[a.key] = v;
  else return bad;
}
export function settings(s, id) {
  const { custom, names, previous, oldWords, ...publicData } = s;
  return { ...publicData, labels: categories, mine: custom[id] || [] };
}
export function prepare(s, ids, replay, mix) {
  sync(s, ids);
  if (replay) {
    if (!s.chrono) for (const t of s.teams) t.spy = "";
    if (mix || s.teams.some((t) => t.ids.length < 2))
      balance(s, ids, Math.min(s.teams.length, Math.floor(ids.length / 2)));
  }
  return s.teams.every((t) => t.ids.length >= 2);
}
// Un identifiant de phase empêche un appui retardé de valider la carte suivante.
export function clock(steps, notify) {
  const timer = alarm(steps, notify);
  let until = 0,
    step = randomUUID(),
    phase;
  const remaining = () => Math.max(0, until - Date.now());
  const stop = timer.stop;
  function enter(label, ms, callback) {
    stop();
    phase = label;
    until = callback ? Date.now() + ms : 0;
    step = randomUUID();
    if (callback) timer.set(ms, callback);
  }
  return {
    enter,
    stop,
    tick: timer.fire,
    get due() {
      return timer.due;
    },
    save: () => ({ timer: timer.save(), until, step, phase }),
    load(saved) {
      timer.load(saved.timer);
      ({ until, step, phase } = saved);
    },
    renew() {
      step = randomUUID();
    },
    get phase() {
      return phase;
    },
    valid: (a) => a.step === step && (!until || remaining() > 0),
    remaining,
    state: () => ({ phase, step, remaining: remaining() }),
  };
}
