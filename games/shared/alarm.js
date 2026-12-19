// Une échéance nommée survit à la sauvegarde, contrairement à une fonction anonyme.
// Avec notify, la minuterie tourne ici. Sans notify, la salle surveille due et appelle fire.
export function alarm(steps, notify) {
  let timer,
    key = null,
    due = 0,
    args = [];
  function stop() {
    clearTimeout(timer);
    key = null;
  }
  function fire() {
    const run = steps[key],
      values = args;
    stop();
    run(...values);
  }
  return {
    stop,
    fire,
    set(ms, step, ...values) {
      stop();
      const found = Object.keys(steps).find((k) => steps[k] === step);
      if (!found) throw Error("Étape non déclarée");
      key = found;
      args = values;
      due = Date.now() + ms;
      if (notify)
        timer = setTimeout(() => {
          fire();
          notify();
        }, ms);
    },
    // Raccourcit l'attente en gardant la même suite.
    hurry(ms) {
      if (key && due > Date.now() + ms) this.set(ms, steps[key], ...args);
    },
    get due() {
      return key ? due : null;
    },
    save: () => ({ key, due, args }),
    load(saved) {
      stop();
      ({ key, due, args } = saved);
    },
  };
}
