import bank from "./mots.json" with { type: "json" };
import { clock, clean, shuffle, member, smallest } from "../equipes/server.js";
import { randomInt } from "node:crypto";
export default { start };
function start(roster, notify, online, s) {
  const c = clock({ change, replace }, notify);
  let teams = s.teams,
    players = [...roster];
  let spies = teams.map(
    (t) =>
      t.spy ||
      shuffle(t.ids.filter((id) => !s.previous?.includes(id)))[0] ||
      t.ids[0],
  );
  s.previous = spies;
  let team = randomInt(2),
    clue = null,
    allowed = null,
    win = null,
    last = null,
    paused,
    turn = 0;
  let words = shuffle(bank)
    .slice(0, 25)
    .map((x) => x.mot);
  let types = shuffle([
    ...Array(9).fill(team),
    ...Array(8).fill(1 - team),
    ...Array(7).fill(2),
    3,
  ]);
  let shown = new Set(),
    proposals = new Map(),
    ends = new Set(),
    holds = new Map(),
    history = [],
    retired = new Set();
  const missing = () => spies.filter((x) => !online(x));
  const agents = () =>
    teams[team].ids.filter(
      (x) => !spies.includes(x) && !retired.has(x) && online(x),
    );
  const score = (i) => types.filter((x, k) => x === i && !shown.has(k)).length;
  function clear() {
    proposals.clear();
    ends.clear();
    holds.clear();
  }
  function timed(phase, ms) {
    c.enter(phase, ms, s.timer ? change : undefined);
  }
  function begin() {
    turn++;
    clue = null;
    allowed = null;
    clear();
    timed("clue", 90000);
  }
  function change() {
    team = 1 - team;
    begin();
  }
  function reveal(i) {
    const type = types[i];
    shown.add(i);
    last = { i, type, team, turn };
    clear();
    c.renew();
    if (type === 3) win = 1 - team;
    else if (type < 2 && score(type) === 0) win = type;
    if (win !== null) {
      c.enter("end");
      return;
    }
    if (allowed !== null) allowed--;
    if (type !== team || allowed === 0) change();
  }
  function check() {
    if (c.phase !== "guess") return;
    const ids = agents(),
      majority = Math.floor(ids.length / 2) + 1;
    if (ids.filter((id) => ends.has(id)).length >= majority) return change();
    if (!s.manual)
      for (const i of proposals.values())
        if (ids.filter((id) => proposals.get(id) === i).length >= majority)
          return reveal(i);
  }
  function resume() {
    if (paused && !missing().length) {
      const { phase, ms } = paused;
      paused = null;
      timed(phase, ms);
      check();
    }
  }
  function disconnect(id) {
    if (c.phase === "end") return;
    proposals.delete(id);
    ends.delete(id);
    holds.delete(id);
    if (spies.includes(id) && !paused) {
      paused = { phase: c.phase, ms: c.remaining() };
      holds.clear();
      c.enter("pause", 20000, replace);
    } else check();
  }
  function replace() {
    c.enter("replace");
  }
  function connect(p) {
    if (!players.some((x) => x.id === p.id)) {
      players.push(p);
      // Les espions retirés ne comptent plus dans l'effectif de jeu.
      const options = teams.map((t) => ({
        ...t,
        ids: t.ids.filter((x) => !retired.has(x)),
      }));
      teams[options.indexOf(smallest(options))].ids.push(p.id);
    }
    resume();
  }
  function act(id, a, host) {
    const bad = "Action impossible pendant cette étape.";
    if (!online(id) || !c.valid(a)) return bad;
    if (host && a.type === "replaceSpy" && c.phase === "replace") {
      const i = member(teams, a.target);
      if (
        i < 0 ||
        online(spies[i]) ||
        !online(a.target) ||
        spies.includes(a.target) ||
        retired.has(a.target)
      )
        return bad;
      // Un ancien espion connaît la grille, il ne peut pas redevenir agent dans cette partie.
      retired.add(spies[i]);
      spies[i] = a.target;
      proposals.delete(a.target);
      ends.delete(a.target);
      resume();
      return;
    }
    if (c.phase === "clue" && a.type === "hint" && spies[team] === id) {
      const text = typeof a.text === "string" ? a.text.normalize() : "";
      if (!/^[a-zA-ZÀ-ÖØ-öø-ÿœŒ]{1,28}$/u.test(text) || !clean(text))
        return "Donne un seul mot, sans espace.";
      if (words.some((w, i) => !shown.has(i) && clean(text).includes(clean(w))))
        return "Ton indice contient un mot de la grille.";
      if (
        a.number !== "∞" &&
        (!Number.isInteger(a.number) || a.number < 0 || a.number > 9)
      )
        return bad;
      clue = { text, number: a.number, team };
      history.push(clue);
      allowed = a.number && a.number !== "∞" ? a.number + 1 : null;
      timed("guess", 120000);
      return;
    }
    if (c.phase !== "guess" || !agents().includes(id)) return bad;
    if (
      a.type === "propose" &&
      Number.isInteger(a.i) &&
      a.i >= 0 &&
      a.i < 25 &&
      !shown.has(a.i)
    ) {
      holds.delete(id);
      ends.delete(id);
      if (proposals.get(id) === a.i) proposals.delete(id);
      else proposals.set(id, a.i);
    } else if (a.type === "endTurn") {
      proposals.delete(id);
      holds.delete(id);
      if (ends.has(id)) ends.delete(id);
      else ends.add(id);
    } else if (s.manual && proposals.has(id) && a.type === "hold") {
      holds.set(id, Date.now());
      return;
    } else if (
      s.manual &&
      a.type === "confirm" &&
      proposals.has(id) &&
      holds.has(id)
    ) {
      const elapsed = Date.now() - holds.get(id);
      holds.delete(id);
      if (elapsed < 600 || elapsed > 6000)
        return "Maintiens le bouton pour valider.";
      reveal(proposals.get(id));
      return;
    } else return bad;
    check();
  }
  function view(id) {
    const spy = spies.includes(id);
    const state = {
      kind: "codes-secrets",
      ...c.state(),
      players,
      teams: teams.map(({ name, ids }, i) => ({ name, ids, score: score(i) })),
      turn,
      team,
      spies,
      clue,
      allowed,
      history,
      last,
      win,
      manual: s.manual,
      proposals: [...proposals],
      ends: [...ends],
      agents: agents(),
      online: players.filter((p) => online(p.id)).map((p) => p.id),
      missing: missing(),
      retired: [...retired],
      grid: words.map((word, i) => ({
        word,
        shown: shown.has(i),
        ...(shown.has(i) || win !== null || spy ? { type: types[i] } : {}),
      })),
    };
    return state;
  }
  begin();
  if (missing().length) disconnect(missing()[0]);
  return {
    view,
    act,
    disconnect,
    connect,
    stop: c.stop,
    get due() {
      return c.due;
    },
    tick: c.tick,
    save: () => ({
      clock: c.save(),
      s,
      teams,
      players,
      spies,
      team,
      clue,
      allowed,
      win,
      last,
      paused,
      turn,
      words,
      types,
      shown,
      proposals,
      ends,
      holds,
      history,
      retired,
    }),
    load(saved) {
      c.load(saved.clock);
      ({
        s,
        teams,
        players,
        spies,
        team,
        clue,
        allowed,
        win,
        last,
        paused,
        turn,
        words,
        types,
        shown,
        proposals,
        ends,
        holds,
        history,
        retired,
      } = saved);
    },
    get finished() {
      return win !== null;
    },
  };
}
