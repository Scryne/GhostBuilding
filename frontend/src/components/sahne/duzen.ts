// Sahnenin geometrisi: bir bakış, yaprakların duracağı yerlerdir. Bakış değişince aynı yapraklar
// eski yerlerinden yenilerine kayar; hesap saf olduğu için ayrı sınanır.
import { TILT, TURN, leafGap } from "@/components/istif/geometri";

export type View = "istif" | "yan" | "perde" | "fark" | "degistir";

/** Yaprağın tuvaldeki yeri: merkeze göre x/y, yerden yükseklik z, kenar s, saydamlık o, soldan kırpma c (yüzde). */
export interface Leaf {
  x: number;
  y: number;
  z: number;
  s: number;
  o: number;
  c: number;
}

export interface Pose {
  cx: number;
  cy: number;
  tilt: number;
  turn: number;
  /** Zeminin kararması, 0-1. */
  dim: number;
  leaves: Leaf[];
}

export interface Box {
  width: number;
  height: number;
  /** Yaprakların kullanabileceği alanın kenarlardan uzaklığı. */
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const GAP = 12;
/** Yan yana bakışta karo adlarının yeri. */
export const CAPTION = 34;
const MAX_LEAF = 640;
const CORNERS = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 0, y: 100 },
  { x: 100, y: 100 },
];

export function poseFor(
  view: View,
  box: Box,
  opts: { count: number; score: number; pair: [number, number]; shown: number[]; split: number; second: boolean; turn: number; solo: number | null }
): Pose {
  const w = Math.max(80, box.width - box.left - box.right);
  const h = Math.max(80, box.height - box.top - box.bottom);
  const cx = box.left + w / 2;
  const middle = box.top + h / 2;
  const [left, right] = opts.pair;
  const all = Array.from({ length: opts.count }, (_, i) => i);

  if (view === "istif") {
    const gap = leafGap(opts.score, opts.count);
    const build = (s: number, cy: number, turn: number): Pose => ({
      cx,
      cy,
      tilt: TILT,
      turn,
      dim: 0,
      leaves: all.map((i) => ({ x: 0, y: 0, z: i * gap * s, s, o: opts.solo === null || opts.solo === i ? 1 : 0.14, c: 0 })),
    });
    // Perspektif doğrusal değil: kutuya sığan en büyük istif birkaç adımda bulunur. Ölçü ilk açıya göredir,
    // sahne dönerken istif büyüyüp küçülmez.
    let s = Math.min(w, h) * 0.6;
    let cy = middle;
    for (let i = 0; i < 12; i++) {
      const pose = build(s, cy, TURN);
      const points = pose.leaves.flatMap((l) => CORNERS.map((c) => project(pose, l, c, box.height)));
      const half = Math.max(...points.map((p) => Math.abs(p.x - cx)));
      const [top, bottom] = [Math.min(...points.map((p) => p.y)), Math.max(...points.map((p) => p.y))];
      cy += middle - (top + bottom) / 2;
      s = Math.min(MAX_LEAF, s * Math.min(w / 2 / half, h / (bottom - top)) ** 0.8);
    }
    return build(s * 0.99, cy, opts.turn);
  }

  if (view === "yan") {
    const n = opts.shown.length;
    const fit = (cols: number) => {
      const rows = Math.ceil(n / cols);
      return Math.min((w - GAP * (cols - 1)) / cols, (h - (GAP + CAPTION) * rows + GAP) / rows);
    };
    const cols = Array.from({ length: n }, (_, i) => i + 1).reduce((best, c) => (fit(c) > fit(best) ? c : best), n);
    const rows = Math.ceil(n / cols);
    const s = crisp(fit(cols));
    const at = (k: number) => ({
      x: ((k % cols) - (cols - 1) / 2) * (s + GAP),
      y: (Math.floor(k / cols) - (rows - 1) / 2) * (s + GAP + CAPTION) + CAPTION / 2,
    });
    return {
      cx,
      cy: middle,
      tilt: 0,
      turn: 0,
      dim: 1,
      leaves: all.map((i) => {
        const k = opts.shown.indexOf(i);
        return { ...at(Math.max(0, k)), z: 0, s, o: k === -1 ? 0 : 1, c: 0 };
      }),
    };
  }

  const s = crisp(Math.min(w, h));
  return {
    cx,
    cy: middle,
    tilt: 0,
    turn: 0,
    dim: 1,
    leaves: all.map((i) => ({
      x: 0,
      y: 0,
      z: 0,
      s,
      o: i === left ? 1 : i !== right ? 0 : view === "degistir" && !opts.second ? 0 : 1,
      c: view === "perde" && i === right ? opts.split : 0,
    })),
  };
}

/** Karo 256 pikseldir; kenar 64'ün katı olursa pikseller neredeyse eşit büyür. */
const crisp = (s: number) => (s >= 192 ? Math.floor(s / 64) * 64 : Math.floor(s));

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t >= 1) return b;
  return {
    cx: mix(a.cx, b.cx, t),
    cy: mix(a.cy, b.cy, t),
    tilt: mix(a.tilt, b.tilt, t),
    turn: mix(a.turn, b.turn, t),
    dim: mix(a.dim, b.dim, t),
    leaves: b.leaves.map((to, i) => {
      const from = a.leaves[i] ?? to;
      return {
        x: mix(from.x, to.x, t),
        y: mix(from.y, to.y, t),
        z: mix(from.z, to.z, t),
        s: mix(from.s, to.s, t),
        o: mix(from.o, to.o, t),
        c: mix(from.c, to.c, t),
      };
    }),
  };
}

export const cameraDistance = (height: number) => 1.5 * height; // MapLibre'nin 36,87° görüş açısı

/** Yaprağın üstündeki bir noktanın (yüzde) ekrandaki yeri. */
export function project(pose: Pose, leaf: Leaf, at: { x: number; y: number }, height: number): { x: number; y: number } {
  const u = (at.x / 100 - 0.5) * leaf.s;
  const v = (at.y / 100 - 0.5) * leaf.s;
  const t = (pose.turn * Math.PI) / 180;
  const p = (pose.tilt * Math.PI) / 180;
  const x = u * Math.cos(t) - v * Math.sin(t);
  const y = u * Math.sin(t) + v * Math.cos(t);
  const y2 = y * Math.cos(p) - leaf.z * Math.sin(p);
  const z2 = y * Math.sin(p) + leaf.z * Math.cos(p);
  const d = cameraDistance(height);
  const k = d / (d - z2);
  return { x: pose.cx + (x + leaf.x) * k, y: pose.cy + (y2 + leaf.y) * k };
}

export const HOME_TURN = TURN;
