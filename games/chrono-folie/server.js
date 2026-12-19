import cards from "./cartes.json" with { type: "json" };
import {
  clock,
  clean,
  shuffle,
  member,
  smallest,
  categories,
} from "../equipes/server.js";
export default { start };
function start(roster, notify, online, s) {
  const c = clock(
    { begin, timeUp, following, nextRound, refuse, abandon },
    notify,
  );
  let teams = s.teams,
    players = [...roster],
    pending = [];
  let scores = teams.map(() => 0),
    cursor = teams.map(() => 0),
    durations = new Map(),
    stats = new Map();
  const custom = s.personal
    ? shuffle(teams.flatMap((t) => t.ids.flatMap((id) => s.custom[id] || [])))
    : [];
  const pool = shuffle(
    cards
      .filter((x) => s.categories.includes(categories.indexOf(x.categorie)))
      .map((x) => x.mot),
  );
  const prior = new Set(s.oldWords || []);
  const unique = new Map();
  for (const x of [...custom, ...pool.filter((x) => !prior.has(x)), ...pool])
    if (!unique.has(clean(x))) unique.set(clean(x), x);
  let deck = shuffle([...unique.values()].slice(0, s.size));
  s.oldWords = deck;
  let round = 0,
    team = 0,
    speaker,
    found = [],
    pile = [],
    startAt,
    attempt = 0,
    left,
    flag,
    interrupted = false,
    turn = 0;
  const name = (id) => players.find((p) => p.id === id)?.name;
  const playerStats = () => {
    if (!stats.has(speaker))
      stats.set(speaker, { passed: 0, final: 0, best: Infinity });
    return stats.get(speaker);
  };
  function intro() {
    round++;
    pile = shuffle(deck);
    found = [];
    for (const p of pending.splice(0)) smallest(teams).ids.push(p.id);
    c.enter("intro", 8500, begin);
  }
  function begin() {
    // Ne pas sauter une équipe entière si le donneur suivant est encore en ligne.
    let tries = 0;
    while (!teams[team].ids.some(online) && tries++ < teams.length)
      team = (team + 1) % teams.length;
    const ids = teams[team].ids;
    if (!ids.some(online)) {
      c.enter("waiting");
      return;
    }
    for (let i = 0; i < ids.length; i++) {
      speaker = ids[cursor[team]++ % ids.length];
      if (online(speaker)) break;
    }
    turn++;
    found = [];
    flag = null;
    interrupted = false;
    run(s.seconds * 1000);
  }
  function run(ms) {
    startAt = Date.now();
    c.enter("live", ms, timeUp);
    if (!online(speaker)) disconnect(speaker);
  }
  function timeUp() {
    record();
    finish();
  }
  function record() {
    const word = pile[0];
    attempt += Date.now() - startAt;
    durations.set(word, (durations.get(word) || 0) + Date.now() - startAt);
  }
  function recycle() {
    attempt = 0;
    if (pile.length) pile.push(pile.shift());
  }
  function finish() {
    recycle();
    flag = null;
    c.enter("recap", 6000, following);
  }
  function following() {
    if (!interrupted) team = (team + 1) % teams.length;
    if (pile.length) begin();
    else c.enter("ranking", 5500, nextRound);
  }
  function nextRound() {
    if (round === 3) c.enter("end");
    else intro();
  }
  function refuse() {
    decide(false);
  }
  function decide(credit) {
    flag = null;
    if (credit) {
      const stat = playerStats();
      stat.best = Math.min(stat.best, attempt);
      attempt = 0;
      if (round === 3) stat.final++;
      found.push(pile.shift());
      scores[team]++;
    } else recycle();
    if (!pile.length) return finish();
    run(left);
  }
  function disconnect(id) {
    if (c.phase !== "live" || id !== speaker) return;
    left = c.remaining();
    record();
    c.enter("pause", 10000, abandon);
  }
  function abandon() {
    interrupted = true;
    finish();
  }
  function connect(p) {
    if (!players.some((x) => x.id === p.id)) {
      players.push(p);
      pending.push(p);
    }
    if (c.phase === "pause" && speaker === p.id) run(left);
    if (c.phase === "waiting" && teams.some((t) => t.ids.some(online))) begin();
  }
  function act(id, a, host) {
    const bad = "Action indisponible sur cette carte.";
    if (!online(id) || !c.valid(a)) return bad;
    if (
      c.phase === "judge" &&
      host &&
      a.type === "judge" &&
      typeof a.credit === "boolean"
    ) {
      decide(a.credit);
      return;
    }
    if (c.phase === "fault" && id === speaker && a.type === "contest") {
      c.enter("judge", 15000, refuse);
      return;
    }
    const group = member(teams, id);
    if (c.phase !== "live" || group < 0) return bad;
    if (a.type === "fault" && group !== team) {
      left = c.remaining();
      record();
      flag = id;
      c.enter("fault", 4500, refuse);
      return;
    }
    if (id !== speaker) return bad;
    if (a.type === "passWord" && round !== 1) {
      record();
      playerStats().passed++;
      recycle();
    } else if (a.type === "found") {
      record();
      found.push(pile.shift());
      scores[team]++;
      const st = playerStats();
      st.best = Math.min(st.best, attempt);
      attempt = 0;
      if (round === 3) st.final++;
    } else return bad;
    if (!pile.length) finish();
    else {
      startAt = Date.now();
      c.renew();
    }
  }
  function awards() {
    const leader = (k, sign = 1) => {
      const entry = [...stats]
        .filter(([, v]) => v[k] && isFinite(v[k]))
        .sort((a, b) => sign * (b[1][k] - a[1][k]))[0];
      return name(entry?.[0]) || "Personne";
    };
    return [
      [s.noises ? "As des bruitages" : "Meilleur mime", leader("final")],
      ["Le plus rapide", leader("best", -1)],
      ["Le roi du passe", leader("passed")],
      [
        "La carte de la soirée",
        [...durations].sort((a, b) => b[1] - a[1])[0]?.[0],
      ],
    ];
  }
  function view(id) {
    const group = member(teams, id);
    const state = {
      kind: "chrono-folie",
      ...c.state(),
      round,
      team,
      turn,
      players,
      speaker,
      flag,
      interrupted,
      noises: s.noises,
      teams: teams.map(({ name, ids }, i) => ({ name, ids, score: scores[i] })),
      count: found.length,
      left: pile.length,
      size: deck.length,
    };
    // Ni un spectateur ni une recrue en attente ne sont des adversaires.
    if (
      ["live", "fault", "judge"].includes(c.phase) &&
      group >= 0 &&
      (group !== team || id === speaker)
    )
      state.word = pile[0];
    if (c.phase === "recap") state.recap = found;
    if (c.phase === "end") state.awards = awards();
    return state;
  }
  intro();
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
      pending,
      scores,
      cursor,
      durations,
      stats,
      deck,
      round,
      team,
      speaker,
      found,
      pile,
      startAt,
      attempt,
      left,
      flag,
      interrupted,
      turn,
    }),
    load(saved) {
      c.load(saved.clock);
      ({
        s,
        teams,
        players,
        pending,
        scores,
        cursor,
        durations,
        stats,
        deck,
        round,
        team,
        speaker,
        found,
        pile,
        startAt,
        attempt,
        left,
        flag,
        interrupted,
        turn,
      } = saved);
    },
    get finished() {
      return c.phase === "end";
    },
  };
}
