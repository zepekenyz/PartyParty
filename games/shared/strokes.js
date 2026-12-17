export const palette = [
  "#151729",
  "#ee3171",
  "#f78619",
  "#f3c51a",
  "#19ac67",
  "#008ad1",
  "#7b45eb",
];
export const widths = [4, 10, 20];
export const maxPoints = 10000,
  maxStrokes = 450;
// Coordonnées entières sur un canevas logique de 600 × 450.
export function validDrawing(v) {
  if (!Array.isArray(v) || v.length > maxStrokes) return false;
  let total = 0;
  return v.every(
    (s) =>
      Array.isArray(s) &&
      s.length === 3 &&
      palette.includes(s[0]) &&
      widths.includes(s[1]) &&
      Array.isArray(s[2]) &&
      s[2].length >= 2 &&
      s[2].length % 2 === 0 &&
      (total += s[2].length / 2) <= maxPoints &&
      s[2].every(
        (n, i) => Number.isInteger(n) && n >= 0 && n <= (i % 2 ? 450 : 600),
      ),
  );
}
