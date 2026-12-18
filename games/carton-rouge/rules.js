export const suits = ["Rose", "Cyan", "Vert", "Jaune"];
export const defaults = {
  stack: true,
  until: false,
  swap: false,
  rotate: false,
  seconds: 30,
  goal: 300,
};
export function valid(o) {
  return (
    !!o &&
    [20, 30, 45].includes(o.seconds) &&
    [0, 200, 300, 500].includes(o.goal) &&
    ["stack", "until", "swap", "rotate"].every((k) => typeof o[k] === "boolean")
  );
}
