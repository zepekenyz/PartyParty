import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Eraser, Undo2, Trash2, Check } from "lucide-react";
import { palette, widths, maxPoints, maxStrokes } from "./strokes";
import "./drawing.css";

export type Stroke = [string, number, number[]];
export function paint(
  ctx: CanvasRenderingContext2D,
  lines: Stroke[],
  limit = Infinity,
) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 600, 450);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const [color, width, pts] of lines) {
    if (limit <= 0) break;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(pts[0], pts[1], width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < Math.min(pts.length, limit * 2); i += 2)
      ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
    limit -= pts.length / 2;
  }
}
const count = (lines: Stroke[]) =>
  lines.reduce((n, s) => n + s[2].length / 2, 0);
export function Picture({
  lines,
  animate = false,
}: {
  lines: Stroke[];
  animate?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = useRef(lines);
  data.current = lines;
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const start = performance.now(),
      size = count(data.current);
    let frame = 0;
    function render() {
      const progress =
        animate && !matchMedia("(prefers-reduced-motion: reduce)").matches
          ? Math.min(
              1,
              (performance.now() - start) / Math.min(3500, 900 + size * 2),
            )
          : 1;
      paint(ctx, data.current, Math.ceil(size * progress));
      if (progress < 1) frame = requestAnimationFrame(render);
    }
    render();
    return () => cancelAnimationFrame(frame);
  }, [animate]);
  return (
    <canvas
      aria-label="Dessin"
      className="sketch"
      ref={ref}
      width={600}
      height={450}
    />
  );
}
export function Drawing({
  initial,
  onChange,
}: {
  initial: Stroke[];
  onChange: (lines: Stroke[]) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    lines = useRef(initial),
    history = useRef<Stroke[][]>([]),
    pointer = useRef<number | null>(null);
  const [color, choose] = useState(palette[0]),
    [width, size] = useState(widths[1]),
    [erase, rub] = useState(false),
    [full, warn] = useState(false);
  const refresh = () => paint(ref.current!.getContext("2d")!, lines.current);
  useEffect(refresh, []);
  function save() {
    refresh();
    onChange(lines.current);
    warn(
      lines.current.length >= maxStrokes || count(lines.current) >= maxPoints,
    );
  }
  function snapshot() {
    history.current.push(lines.current.slice());
    if (history.current.length > 50) history.current.shift();
  }
  function move(e: PointerEvent<HTMLCanvasElement>, first = false) {
    if (pointer.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect();
    const x = Math.round(
      Math.max(0, Math.min(600, ((e.clientX - b.left) * 600) / b.width)),
    );
    const y = Math.round(
      Math.max(0, Math.min(450, ((e.clientY - b.top) * 450) / b.height)),
    );
    if (erase) {
      // Gomme vectorielle : retirer le trait touché, même entre deux points éloignés.
      lines.current = lines.current.filter(([, w, p]) => {
        for (let i = 0; i < p.length; i += 2) {
          const dx = (p[i + 2] ?? p[i]) - p[i],
            dy = (p[i + 3] ?? p[i + 1]) - p[i + 1];
          const t = Math.max(
            0,
            Math.min(
              1,
              ((x - p[i]) * dx + (y - p[i + 1]) * dy) /
                (dx * dx + dy * dy || 1),
            ),
          );
          if (Math.hypot(x - p[i] - t * dx, y - p[i + 1] - t * dy) < 12 + w / 2)
            return false;
        }
        return true;
      });
    } else {
      if (count(lines.current) >= maxPoints) return;
      if (first) lines.current = [...lines.current, [color, width, [x, y]]];
      else {
        const p = lines.current.at(-1)![2];
        if (Math.hypot(p.at(-2)! - x, p.at(-1)! - y) < 2) return;
        p.push(x, y);
      }
    }
    save();
  }
  function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current === e.pointerId) {
      pointer.current = null;
      save();
    }
  }
  return (
    <div className="sketchPad">
      <canvas
        aria-label="Zone de dessin"
        ref={ref}
        width={600}
        height={450}
        className="sketch"
        onPointerDown={(e) => {
          if (
            pointer.current !== null ||
            (!erase &&
              (lines.current.length >= maxStrokes ||
                count(lines.current) >= maxPoints))
          )
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pointer.current = e.pointerId;
          snapshot();
          move(e, true);
        }}
        onPointerMove={(e) => move(e)}
        onPointerUp={finish}
        onLostPointerCapture={finish}
        onPointerCancel={finish}
        onContextMenu={(e) => e.preventDefault()}
      />
      <div>
        {palette.map((c, i) => (
          <button
            type="button"
            aria-label={
              ["Noir", "Rose", "Orange", "Jaune", "Vert", "Bleu", "Violet"][i]
            }
            style={{ background: c }}
            key={c}
            aria-pressed={!erase && color === c}
            onClick={() => {
              choose(c);
              rub(false);
            }}
          >
            {!erase && color === c && <Check />}
          </button>
        ))}
      </div>
      <div>
        {widths.map((w, i) => (
          <button
            type="button"
            key={w}
            aria-label={["Fin", "Moyen", "Épais"][i]}
            aria-pressed={!erase && width === w}
            onClick={() => {
              size(w);
              rub(false);
            }}
          >
            <span style={{ width: w, height: w }} />
          </button>
        ))}
        <button
          type="button"
          aria-label="Gomme"
          aria-pressed={erase}
          onClick={() => rub(!erase)}
        >
          <Eraser />
        </button>
        <button
          type="button"
          aria-label="Annuler"
          onClick={() => {
            lines.current = history.current.pop() ?? lines.current;
            save();
          }}
        >
          <Undo2 />
        </button>
        <button
          type="button"
          aria-label="Tout effacer"
          onClick={() => {
            snapshot();
            lines.current = [];
            save();
          }}
        >
          <Trash2 />
        </button>
      </div>
      {full && (
        <small>Limite atteinte · Utilise la gomme pour continuer.</small>
      )}
    </div>
  );
}
