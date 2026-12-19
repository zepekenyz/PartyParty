import { randomInt, randomUUID } from "node:crypto";
import { defaults } from "./rules.js";
import bank from "./questions.json" with { type: "json" };

function shuffle(values) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function leaders(values) {
  const totals = new Map();
  for (const id of values) totals.set(id, (totals.get(id) || 0) + 1);
  const max = Math.max(0, ...totals.values());
  return [...totals.keys()].filter((k) => totals.get(k) === max);
}
import { alarm } from "../shared/alarm.js";
export default { start };
function start(roster, notify, online = () => true, options = defaults) {
  if (roster.length < 3 || roster.length > 8)
    throw Error("Il faut entre 3 et 8 joueurs.");
  let players = roster.map(({ id, name, face, color }) => ({
    id,
    name,
    face,
    color,
    total: 0,
    gain: 0,
    correct: 0,
    predictable: 0,
    frames: 0,
  }));
  const find = (id) => players.find((p) => p.id === id);
  let deck = shuffle(
    bank.filter((q) => q.categorie === (options?.theme ?? defaults.theme)),
  ).slice(0, 4);
  let archive = [];
  let step,
    phase,
    until,
    turn = 0,
    answers,
    order,
    index,
    votes,
    frame,
    winner;
  const clock = alarm(
    { round, prepare, nextAnswer, ballots, reveal, favorites, decide, end },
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
    turn++;
    answers = new Map();
    votes = new Map();
    index = -1;
    order = [];
    for (const p of players) p.gain = 0;
    enter("question", 60000, prepare);
  }
  function prepare() {
    order = shuffle(answers.values());
    nextAnswer();
  }
  function nextAnswer() {
    votes = new Map();
    if (++index >= order.length) {
      for (const p of players) p.total += p.gain;
      return enter("scores", 6500, turn === 4 ? favorites : round);
    }
    enter("guess", 20000, ballots);
  }
  function ballots() {
    // Les bulletins sont montrés avant de calculer les gains qui trahiraient l’auteur.
    enter("ballots", 1800 + votes.size * 500, reveal);
  }
  function reveal() {
    const current = order[index],
      author = find(current.author);
    const factor = turn === 4 ? 2 : 1;
    for (const [from, to] of votes) {
      if (from === author.id) continue;
      if (to === author.id) {
        find(from).gain += 500 * factor;
        find(from).correct++;
        author.predictable++;
      } else author.gain += 300 * factor;
    }
    // Le vote de diversion compte dans la majorité, jamais comme une erreur rémunérée.
    const top = leaders(votes.values());
    frame = top.length === 1 && top[0] !== author.id;
    if (frame) {
      author.frames++;
      author.gain += 500 * factor;
    }
    archive.push(current);
    enter("reveal", 5000, nextAnswer);
  }
  const eligible = (id) => archive.some((a) => a.author !== id);
  function favorites() {
    votes = new Map();
    if (!archive.length) return end();
    enter("favorite", 60000, decide);
  }
  function decide() {
    const top = leaders(votes.values());
    if (!top.length) return end();
    winner = archive.find((a) => a.key === top[randomInt(top.length)]);
    enter("winner", 8500, end);
  }
  function end() {
    enter("end", 0);
  }
  function advance() {
    const present = players.filter((p) => online(p.id));
    if (!present.length) return;
    if (["question"].includes(phase) && present.every((p) => answers.has(p.id)))
      return prepare();
    if (["guess"].includes(phase) && present.every((p) => votes.has(p.id)))
      return ballots();
    if (
      ["favorite"].includes(phase) &&
      present.every((p) => !eligible(p.id) || votes.has(p.id))
    )
      return decide();
  }
  function act(id, a) {
    if (!find(id) || step !== a.step || Date.now() >= until)
      return "Cette action n’est plus disponible.";
    if (phase === "question" && a.type === "answer" && !answers.has(id)) {
      const text =
        typeof a.text === "string"
          ? a.text.normalize().trim().replace(/\s+/gu, " ")
          : "";
      if (!text.replace(/\p{Cf}/gu, "") || [...text].length > 60)
        return "Écris une réponse de 1 à 60 caractères.";
      answers.set(id, { key: randomUUID(), text, author: id, turn });
      advance();
    } else if (
      phase === "guess" &&
      a.type === "vote" &&
      !votes.has(id) &&
      find(a.target) &&
      a.target !== id
    ) {
      votes.set(id, a.target);
      advance();
    } else if (
      phase === "favorite" &&
      a.type === "favorite" &&
      !votes.has(id) &&
      archive.some((x) => x.key === a.key && x.author !== id)
    ) {
      votes.set(id, a.key);
      advance();
    } else return "Vote ou réponse impossible, ou déjà enregistré.";
  }
  // Liste blanche par phase. Deux textes identiques ont toujours deux reçus différents.
  function view(id) {
    const state = {
      kind: "qui-a-ecrit",
      phase,
      step,
      turn,
      remaining: Math.max(0, until - Date.now()),
      players: players.map((p) => ({ ...p })),
    };
    if (["question", "guess", "ballots", "reveal"].includes(phase))
      state.question = deck[turn - 1].question;
    if (phase === "question") state.answered = [...answers.keys()];
    if (["guess", "ballots", "reveal"].includes(phase)) {
      const current = order[index];
      state.entry = {
        text: current.text,
        key: current.key,
        number: index + 1,
        count: order.length,
      };
      if (answers.has(id)) state.receipt = answers.get(id).key;
      if (phase === "guess") {
        state.voted = votes.has(id);
        state.count = votes.size;
      } else state.ballots = [...votes];
      if (phase === "reveal") {
        state.author = current.author;
        state.frame = frame;
      }
    }
    if (phase === "favorite") {
      state.count = votes.size;
      state.eligible = players.filter((p) => eligible(p.id)).length;
      state.voted = votes.has(id);
      if (find(id))
        state.choices = archive
          .filter((a) => a.author !== id)
          .map((a) => ({ ...a, question: deck[a.turn - 1].question }));
    }
    if (winner)
      state.winner = { ...winner, question: deck[winner.turn - 1].question };
    return state;
  }
  round();
  return {
    view,
    act,
    disconnect: advance,
    stop,
    get due() {
      return clock.due;
    },
    tick: clock.fire,
    save: () => ({
      clock: clock.save(),
      deck,
      players,
      archive,
      step,
      phase,
      until,
      turn,
      answers,
      order,
      index,
      votes,
      frame,
      winner,
    }),
    load(saved) {
      clock.load(saved.clock);
      ({
        deck,
        players,
        archive,
        step,
        phase,
        until,
        turn,
        answers,
        order,
        index,
        votes,
        frame,
        winner,
      } = saved);
    },
    get finished() {
      return phase === "end";
    },
  };
}
