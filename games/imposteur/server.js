import { randomInt, randomUUID } from "node:crypto";
import bank from "./mots.json" with { type: "json" };

function shuffle(values) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const normalized = (s) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\p{M}\s\p{Cf}‐‑-]/gu, "");
export function sameWord(a, b) {
  const x = normalized(a),
    y = normalized(b);
  const plural = (one, many) =>
    many === one + "s" ||
    (/(au|eu|ou)$/.test(one) && many === one + "x") ||
    (one.endsWith("al") && many === one.slice(0, -2) + "aux");
  return x === y || plural(x, y) || plural(y, x);
}
import { alarm } from "../shared/alarm.js";
export default { start };
function start(roster, notify, online = () => true) {
  if (roster.length < 3 || roster.length > 8)
    throw Error("Il faut entre 3 et 8 joueurs.");
  let deck = shuffle(bank);
  let players = roster.map(({ id, name, face, color }) => ({
    id,
    name,
    face,
    color,
    total: 0,
    gain: 0,
    bluffs: 0,
    correct: 0,
    suspicions: 0,
  }));
  const find = (id) => players.find((p) => p.id === id);
  // La rotation et la paire restent privées, même dans les statistiques publiques.
  let uses = new Map(players.map((p) => [p.id, 0]));
  let turn = 0,
    previous,
    spy,
    common,
    other,
    phase,
    until,
    step,
    orders,
    slot,
    votes,
    selected,
    stolen,
    counts;
  const clock = alarm(
    { nextClue, beginVote, tally, verdict, judge, fail, ranking, after },
    notify,
  );
  const stop = clock.stop;
  function enter(name, ms, next) {
    stop();
    phase = name;
    step = randomUUID();
    until = ms ? Date.now() + ms : 0;
    if (ms) clock.set(ms, next);
  }
  function round() {
    const pair = deck[turn++];
    [common, other] = shuffle([pair.mot, pair.motImposteur]);
    const connected = players.filter((p) => online(p.id));
    let pool = connected.length ? connected : players;
    if (pool.length > 1) pool = pool.filter((p) => p.id !== previous);
    const least = Math.min(...pool.map((p) => uses.get(p.id)));
    spy = shuffle(pool.filter((p) => uses.get(p.id) === least))[0].id;
    previous = spy;
    uses.set(spy, uses.get(spy) + 1);
    for (const p of players) {
      p.gain = 0;
      p.clues = [null, null];
    }
    orders = [...shuffle(players), ...shuffle(players)];
    slot = -1;
    votes = new Map();
    selected = null;
    stolen = false;
    counts = new Map();
    enter("secret", 8000, nextClue);
  }
  function nextClue() {
    while (++slot < orders.length) {
      if (online(orders[slot].id)) return enter("clue", 20000, nextClue);
    }
    enter("debate", 60000, beginVote);
  }
  function beginVote() {
    enter("vote", 30000, tally);
  }
  function tally() {
    for (const target of votes.values())
      counts.set(target, (counts.get(target) || 0) + 1);
    const highest = Math.max(0, ...counts.values());
    const leaders = players.filter((p) => (counts.get(p.id) || 0) === highest);
    selected = leaders.length === 1 ? leaders[0].id : null;
    enter("ballots", 1800 + votes.size * 650, verdict);
  }
  function verdict() {
    enter("verdict", 3500, judge);
  }
  function judge() {
    if (selected === spy && online(spy)) enter("guess", 20000, fail);
    else fail();
  }
  function fail() {
    finish(false);
  }
  function finish(success) {
    stolen = success;
    for (const p of players) {
      p.suspicions += counts.get(p.id) || 0;
      if (p.id === spy) {
        p.gain = selected !== spy ? 1500 : success ? 1000 : 0;
        if (p.gain) p.bluffs++;
      } else {
        if (votes.get(p.id) === spy) {
          p.gain += 500;
          p.correct++;
        }
        if (selected === spy && !success) p.gain += 500;
      }
      p.total += p.gain;
    }
    enter("result", 8500, ranking);
  }
  function ranking() {
    enter("scores", 6000, after);
  }
  function after() {
    if (turn === 5) enter("end", 0);
    else round();
  }
  function advance() {
    const present = players.filter((p) => online(p.id));
    if (!present.length) return;
    if (["vote"].includes(phase) && present.every((p) => votes.has(p.id)))
      return tally();
  }
  function act(id, a, isHost = false) {
    if (!find(id) || !online(id) || step !== a.step || Date.now() >= until)
      return "Cette action n’est plus disponible.";
    const text = typeof a.text === "string" ? a.text.normalize() : "";
    if (phase === "clue" && a.type === "clue" && orders[slot].id === id) {
      if (!/^\p{L}+(?:[-'’]\p{L}+)*$/u.test(text) || [...text].length > 20)
        return "Un seul mot, sans espace, 20 caractères maximum.";
      if ([common, other].some((w) => normalized(text).includes(normalized(w))))
        return "Indice trop proche du mot secret. Essaie autre chose.";
      find(id).clues[Math.floor(slot / players.length)] = text;
      nextClue();
    } else if (phase === "debate" && isHost && a.type === "skip") beginVote();
    else if (
      phase === "vote" &&
      a.type === "vote" &&
      !votes.has(id) &&
      find(a.target) &&
      a.target !== id
    ) {
      votes.set(id, a.target);
      advance();
    } else if (phase === "guess" && id === spy && a.type === "guess") {
      if (!normalized(text) || text.length > 60) return "Entre un mot.";
      finish(sameWord(text, common));
    } else return "Action interdite ou déjà validée.";
  }
  function disconnect(id) {
    if (phase === "clue" && orders[slot].id === id) nextClue();
    else if (phase === "guess" && id === spy) finish(false);
    else advance();
  }
  // Construire chaque message par liste blanche. Le plateau n'a aucun identifiant.
  function view(id) {
    const state = {
      kind: "imposteur",
      phase,
      step,
      turn,
      remaining: Math.max(0, until - Date.now()),
      players: players.map((p) => ({ ...p, online: online(p.id) })),
      voted: [...votes.keys()],
    };
    if (phase === "clue") {
      state.active = orders[slot].id;
      state.lap = 1 + Math.floor(slot / players.length);
    }
    if (id !== undefined) {
      // Le rôle n'est dit à chacun qu'une fois la manche résolue.
      if (find(id) && phase === "result") state.traitor = id === spy;
      if (find(id) && ["secret", "clue", "debate", "vote"].includes(phase))
        state.word = id === spy ? other : common;
      if (phase === "guess" && id === spy) state.prompt = true;
    } else {
      if (phase === "ballots") state.ballots = [...votes];
      if (phase === "verdict") state.selected = selected;
      if (phase === "result")
        state.result = {
          spy,
          common,
          other,
          stolen,
          caught: selected === spy,
          tie: !selected,
        };
    }
    return state;
  }
  round();
  return {
    view,
    act,
    disconnect,
    stop,
    get due() {
      return clock.due;
    },
    tick: clock.fire,
    save: () => ({
      clock: clock.save(),
      deck,
      players,
      uses,
      turn,
      previous,
      spy,
      common,
      other,
      phase,
      until,
      step,
      orders,
      slot,
      votes,
      selected,
      stolen,
      counts,
    }),
    load(saved) {
      clock.load(saved.clock);
      ({
        deck,
        players,
        uses,
        turn,
        previous,
        spy,
        common,
        other,
        phase,
        until,
        step,
        orders,
        slot,
        votes,
        selected,
        stolen,
        counts,
      } = saved);
    },
    get finished() {
      return phase === "end";
    },
  };
}
