"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { ofThem } from "@/lib/ek";
import { formatScore } from "@/lib/format";
import { axisPosition, baselineFor, percent, rankSentence, type Baseline, type Signal } from "@/lib/yerler";
import { Istif } from "@/components/istif/Istif";
import { Section } from "./Section";

const show = (signal: Signal, v: number) => (signal === "diff" ? percent(v) : formatScore(v));

/** Çakışmadan dizme: her karo, kendi değerinin üstünde ilk boş sıraya oturur. */
export function stackDots(xs: number[], size: number): number[] {
  const rows: number[][] = [];
  const out: number[] = new Array(xs.length);
  [...xs.keys()]
    .sort((a, b) => xs[a] - xs[b])
    .forEach((i) => {
      let row = rows.findIndex((r) => r.every((x) => Math.abs(x - xs[i]) >= size));
      if (row === -1) row = rows.push([]) - 1;
      rows[row].push(xs[i]);
      out[i] = row;
    });
  return out;
}

const place = (base: Baseline, signal: Signal, width: number, size: number) =>
  base.places.map((p) => size / 2 + axisPosition(p[signal], base[signal]) * (width - size));

/**
 * Bu yer, tabanın gerçek karoları arasında nerede? Puanın nereden geldiği burada görülür: çizgi,
 * ölçülmüş sıradan yerlerden çıkar ve onu geçen sıradan yer de adıyla yazılır.
 */
export function KiyasSeridi({
  id,
  name,
  tiles,
  score,
  values,
  first,
  dense,
}: {
  id: string;
  name: string;
  tiles: { provider: string; image_url: string }[];
  score: number;
  values: { diff: number; blur: number };
  /** Puanı belirleyen sinyal; şerit onunla açılır. */
  first: Signal;
  dense?: boolean;
}) {
  const [signal, setSignal] = useState<Signal>(first);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const base = baselineFor(tiles.length);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // Yığın yükselmesin diye karo boyu iki ölçü için ortak seçilir: en çok altı sıraya inen en büyük boy.
  const dot = useMemo(() => {
    const most = width >= 900 ? 56 : width >= 560 ? 40 : 28;
    if (!base || !width) return most;
    for (let size = most; size > 18; size -= 4) {
      const rows = (["diff", "blur"] as const).map((s) => Math.max(...stackDots(place(base, s, width, size), size + 2)));
      if (Math.min(...rows) < 6) return size;
    }
    return 18;
  }, [base, width]);
  const places = useMemo(() => {
    if (!base || !width) return [];
    const xs = place(base, signal, width, dot);
    const rows = stackDots(xs, dot + 2);
    return base.places.map((p, i) => ({ ...p, i, x: xs[i], row: rows[i] }));
  }, [base, signal, width, dot]);

  if (!base) return null;
  const limits = base[signal];
  const value = values[signal];
  const n = base.places.length;
  const beyond = base.places.filter((p) => p[signal] > limits.p99);
  const line = dot / 2 + axisPosition(limits.p99, limits) * (width - dot);
  const here = dot / 2 + axisPosition(value, limits) * (width - dot);
  const height = (Math.max(1, ...places.map((p) => p.row)) + 1) * (dot + 2);
  const sheet = `/karo/taban-${tiles.length}.webp`;
  const stack = dense || width < 560 ? 54 : 92;
  // İstif kenarda kesilmez; adı soluna, sığmazsa sağına yazılır.
  const center = Math.min(width - stack * 0.72, Math.max(stack * 0.72, here));
  const labelLeft = center - stack * 0.8 > (dense || width < 560 ? 70 : 320);

  return (
    <Section id={id} title="Sıradan yerlerle kıyas">
      <div className={cn("flex flex-wrap items-start justify-between gap-x-10 gap-y-4", dense && "flex-col")}>
        <p className="max-w-[60ch]">
          {rankSentence(tiles.length, signal, value)} Aşağıdaki her kare, aynı yöntemle ölçülmüş sıradan bir yerin gerçek karosudur.
        </p>
        <fieldset className="flex gap-1 rounded-md bg-surface p-1">
          <legend className="sr-only">Kıyaslanan ölçü</legend>
          {(["diff", "blur"] as const).map((s) => (
            <label
              key={s}
              className={cn(
                "press relative flex min-h-11 cursor-pointer items-center rounded-sm px-4 text-sm font-semibold",
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-sea",
                s === signal ? "bg-ink text-ground" : "hover:bg-tint"
              )}
            >
              <input type="radio" name={`${id}-olcu`} checked={s === signal} onChange={() => setSignal(s)} className="absolute inset-0 cursor-pointer opacity-0" />
              {s === "diff" ? "Görüntü farkı" : "Bulanıklık farkı"}
            </label>
          ))}
        </fieldset>
      </div>

      <div ref={box} className="relative mt-6" aria-hidden>
        {width > 0 && (
          <>
            <div className="relative" style={{ height: stack * 1.9 }}>
              <div className="absolute bottom-0 -translate-x-1/2" style={{ left: center }}>
                <Istif tiles={tiles} score={score} size={stack} />
              </div>
              <p
                className={cn("absolute bottom-2 whitespace-nowrap", labelLeft && "text-right")}
                style={labelLeft ? { right: width - center + stack * 0.8 } : { left: center + stack * 0.8 }}
              >
                <span className="block font-display text-lg font-bold leading-tight">{dense || width < 560 ? "Bu yer" : name}</span>
                <span className="nums text-sm">{show(signal, value)}</span>
              </p>
            </div>
            <div className="relative mt-3" style={{ height }}>
              <div className="absolute inset-y-0 left-0 rounded-l-md bg-ink/[0.07]" style={{ width: line }} />
              <div className="absolute inset-y-0 right-0 rounded-r-md bg-mark-bright/25" style={{ left: line }} />
              {places.map((p) => (
                <span
                  key={p.name}
                  title={`${p.name}: ${show(signal, p[signal])}`}
                  className={cn("tile-image absolute rounded-leaf shadow-[0_0_0_1.5px_#fff]", p[signal] > limits.p99 && "z-10 shadow-[0_0_0_3px_#FFB547]")}
                  style={{
                    width: dot,
                    height: dot,
                    left: p.x - dot / 2,
                    bottom: p.row * (dot + 2) + 1,
                    backgroundImage: `url(${sheet})`,
                    backgroundSize: `${n * 100}% 100%`,
                    backgroundPosition: `${(p.i / (n - 1)) * 100}% 0`,
                  }}
                />
              ))}
              <div className="absolute -bottom-2 -top-3 w-[3px] -translate-x-1/2 rounded-full bg-ink" style={{ left: line }} />
              <div className="absolute -top-3 bottom-0 w-[3px] -translate-x-1/2 rounded-full bg-mark-bright" style={{ left: here }} />
            </div>
            <p className="nums mt-3 text-right text-sm" style={{ width: Math.min(width, line + 4) }}>
              <span className="font-semibold">Çizgi {show(signal, limits.p99)}</span>
              <span className="block text-muted">
                {n} yerin {ofThem(n - beyond.length)} solunda
              </span>
            </p>
          </>
        )}
      </div>

      <p className="mt-4 max-w-[70ch] text-sm text-muted">
        {beyond.length > 0
          ? `${beyond.map((p) => p.name).join(", ")} sıradan bir yer olduğu halde çizgiyi geçti (${beyond.map((p) => show(signal, p[signal])).join(", ")}). Yani çizgiyi geçmek tek başına bir şey kanıtlamaz.`
          : "Ölçülen sıradan yerlerin hiçbiri çizgiyi geçmedi; örneklem küçük olduğu için bu bir kesinlik değildir."}{" "}
        Eksen eşit aralıklı değil: sağ uç, fark okunabilsin diye açıldı.
      </p>
      <details className="group mt-2">
        <summary className="link inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">Ölçülen {n} yerin tablosu</summary>
        <div className="mt-2 max-h-80 max-w-xl overflow-auto rounded-md bg-surface">
          <table className="nums w-full text-left text-sm">
            <thead className="sticky top-0 bg-surface">
              <tr>
                <th className="px-4 py-2 font-semibold">Yer</th>
                <th className="px-4 py-2 text-right font-semibold">Görüntü farkı</th>
                <th className="px-4 py-2 text-right font-semibold">Bulanıklık</th>
              </tr>
            </thead>
            <tbody>
              {[...base.places]
                .sort((a, b) => b[signal] - a[signal])
                .map((p) => (
                  <tr key={p.name} className="border-t border-rule">
                    <td className="px-4 py-1.5">{p.name}</td>
                    <td className="px-4 py-1.5 text-right">{percent(p.diff)}</td>
                    <td className="px-4 py-1.5 text-right">{formatScore(p.blur)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </details>
    </Section>
  );
}
