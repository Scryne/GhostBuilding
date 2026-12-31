"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { Map as MapLibre } from "maplibre-gl";
import { Blend, Columns2, Layers, Pause, Play, Repeat2, RotateCcw, RotateCw, SplitSquareHorizontal } from "lucide-react";
import { cn } from "@/lib/cn";
import { resolveMediaUrl } from "@/lib/site";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { IconButton } from "@/components/ui/Button";
import { Tile } from "@/components/istif/Tile";
import { Zemin } from "@/components/istif/Zemin";
import { TILT } from "@/components/istif/geometri";
import { CAPTION, HOME_TURN, cameraDistance, mixPose, poseFor, project, type Box, type Pose, type View } from "./duzen";

const ZeminHarita = dynamic(() => import("./ZeminHarita"), { ssr: false });

export interface Frame {
  key: string;
  label: string;
  short: string;
  src: string;
  alt: string;
  /** Karonun kısa işareti, ör. "En bulanık". */
  flag?: string | null;
}

const VIEWS: { id: View; label: string; hint: string; Icon: typeof Layers }[] = [
  { id: "istif", label: "İstif", hint: "Yaprakların arası puan kadar. Bir yaprağın üstünde gezin: halka bütün kaynaklarda aynı noktadır.", Icon: Layers },
  { id: "yan", label: "Yan yana", hint: "Bir karonun üstünde gezin: nişan bütün kaynaklarda aynı noktayı gösterir.", Icon: Columns2 },
  { id: "perde", label: "Perde", hint: "Ayırıcıyı sürükleyin ya da ok tuşlarını kullanın.", Icon: SplitSquareHorizontal },
  { id: "fark", label: "Fark", hint: "Siyah: iki kaynakta aynı. Ne kadar parlaksa o kadar farklı.", Icon: Blend },
  { id: "degistir", label: "Değiştir", hint: "Karoya basın ya da oynatın: aynı kalan durur, değişen göze çarpar.", Icon: Repeat2 },
];

const ZOOMS = [1, 2, 4] as const;
const BASE = 512;
const MOVE_MS = 640;
const clamp = (v: number) => Math.min(100, Math.max(0, v));
const ease = (t: number) => 1 - (1 - t) ** 3;

interface SahneProps {
  frames: Frame[];
  /** Başlangıçta karşılaştırılacak iki karonun anahtarları. */
  pair?: [string, string] | null;
  score?: number;
  /** Zemini çizilecek yer; yoksa sahne koyu ve düzdür. */
  place?: { lat: number; lng: number };
  /** page: tam sayfa, harita zeminli. dock: panel içinde. inline: bir bölümün içinde. */
  layout: "page" | "dock" | "inline";
  initialView?: View;
  leftLabel?: string;
  rightLabel?: string;
  /** Sayfa sahnesinde istifin yanında duran levha; yan yana bakışta daralır. */
  panel?: (compact: boolean) => ReactNode;
  credits?: string;
}

/** Kanıt sahnesi: aynı yerin karoları, beş bakış, tek hareket. */
export function Sahne(props: SahneProps) {
  if (props.frames.length < 2) return <Single {...props} />;
  return <Stage {...props} />;
}

function Single({ frames, panel }: SahneProps) {
  return (
    <div className="bg-deep px-5 pb-10 pt-28 text-white">
      <div className="mx-auto grid max-w-page gap-8 lg:grid-cols-[1fr_26rem]">
        <div>
          {frames[0] && (
            <div className="relative aspect-square max-w-md overflow-hidden rounded-leaf bg-ink">
              <Tile src={frames[0].src} alt={frames[0].alt} sizes="448px" />
            </div>
          )}
          <p className="mt-4">Karşılaştırma için en az iki kaynağın karosu gerekir.</p>
        </div>
        {panel?.(false)}
      </div>
    </div>
  );
}

function Stage({
  frames,
  pair,
  score = 0,
  place,
  layout,
  initialView = "istif",
  leftLabel = "Birinci kaynak",
  rightLabel = "İkinci kaynak",
  panel,
  credits,
}: SahneProps) {
  const id = useId();
  const wide = useMediaQuery("(min-width: 1024px)") && layout === "page";
  const [view, setView] = useState<View>(initialView);
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const [leftKey, setLeftKey] = useState(pair?.[0] ?? frames[0].key);
  const [rightKey, setRightKey] = useState(pair?.[1] ?? frames[1].key);
  const [split, setSplit] = useState(50);
  const [second, setSecond] = useState(false);
  const [playing, setPlaying] = useState(false);
  const idle = useIdle();
  const [solo, setSolo] = useState<string | null>(null);
  const [turn, setTurn] = useState(HOME_TURN);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [settled, setSettled] = useState(true);

  const stage = useRef<HTMLDivElement>(null);
  const leaves = useRef<(HTMLDivElement | null)[]>([]);
  const dim = useRef<HTMLDivElement>(null);
  const thread = useRef<SVGLineElement>(null);
  const map = useRef<MapLibre | null>(null);
  const now = useRef<Pose | null>(null);
  const loop = useRef(0);
  const instant = useRef(false);
  const dragging = useRef(false);

  const left = Math.max(0, frames.findIndex((f) => f.key === leftKey));
  const wantedRight = frames.findIndex((f) => f.key === rightKey);
  const right = wantedRight !== -1 && wantedRight !== left ? wantedRight : frames.findIndex((_, i) => i !== left);
  const soloIndex = solo === null ? null : frames.findIndex((f) => f.key === solo);
  const views = place ? VIEWS : VIEWS.filter((v) => v.id !== "istif");
  const compact = wide && view === "yan";
  const flat = view !== "istif";
  const at = focus ?? { x: 50, y: 50 };

  useLayoutEffect(() => {
    const element = stage.current!;
    const read = () => {
      instant.current = true; // Pencere boyu değişince yapraklar uçmaz, yerine oturur.
      setSize({ width: element.clientWidth, height: element.clientHeight });
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  const count = frames.length;
  const target = useMemo<Pose | null>(() => {
    if (!size) return null;
    const narrow = size.width < 640;
    const box: Box = {
      ...size,
      top: wide ? (flat ? 92 : 84) : layout === "page" ? 76 : flat ? 12 : 8,
      right: wide ? (compact ? 24 : 468) : 12,
      bottom: wide ? 96 : flat ? 12 : 92,
      left: wide ? (flat ? 24 : 170) : 12,
    };
    const shown = narrow ? [left, right] : frames.map((_, i) => i);
    return poseFor(view, box, { count, score, pair: [left, right], shown, split, second, turn, solo: soloIndex });
  }, [size, wide, layout, flat, compact, left, right, frames, view, count, score, split, second, turn, soloIndex]);

  const paint = useCallback((pose: Pose) => {
    now.current = pose;
    const box = stage.current;
    if (!box) return;
    pose.leaves.forEach((l, i) => {
      const el = leaves.current[i];
      if (!el) return;
      el.style.transform = `translate(${pose.cx - BASE / 2}px, ${pose.cy - BASE / 2}px) translate(${l.x}px, ${l.y}px) rotateX(${pose.tilt}deg) rotateZ(${pose.turn}deg) translateZ(${l.z}px) scale(${l.s / BASE})`;
      el.style.opacity = String(l.o);
      el.style.clipPath = l.c > 0 ? `inset(0 0 0 ${l.c}%)` : "";
      el.style.setProperty("--ters", String(BASE / l.s));
    });
    const holder = leaves.current[0]?.parentElement;
    if (holder) holder.style.perspectiveOrigin = `${pose.cx}px ${pose.cy}px`;
    if (dim.current) dim.current.style.opacity = String(pose.dim);
    if (map.current && place) {
      const { clientWidth: w, clientHeight: h } = box;
      const s = pose.leaves[0].s;
      map.current.jumpTo({
        center: [place.lng, place.lat],
        zoom: 16 + Math.log2(s / BASE),
        pitch: pose.tilt,
        bearing: -pose.turn,
        padding: {
          left: Math.max(0, 2 * pose.cx - w),
          right: Math.max(0, w - 2 * pose.cx),
          top: Math.max(0, 2 * pose.cy - h),
          bottom: Math.max(0, h - 2 * pose.cy),
        },
      });
    }
  }, [place]);

  useLayoutEffect(() => {
    if (!target) return;
    cancelAnimationFrame(loop.current);
    const first = now.current === null;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Açılışta istif kapalı başlar ve puan kadar açılır.
    const from = first ? { ...target, leaves: target.leaves.map((l) => ({ ...l, z: l.z * 0.12 })) } : now.current!;
    if (calm || dragging.current || (instant.current && !first)) {
      instant.current = false;
      paint(target);
      return;
    }
    instant.current = false;
    paint(from);
    let start = 0;
    const step = (time: number) => {
      start ||= time;
      const t = Math.min(1, (time - start) / (first ? 900 : MOVE_MS));
      paint(mixPose(from, target, ease(t)));
      if (t < 1) loop.current = requestAnimationFrame(step);
      else setSettled(true);
    };
    loop.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(loop.current);
  }, [target, paint]);

  // Nişanı iki uçtaki yaprağa bağlayan iplik; yalnız istifte ve hareket bitince.
  useLayoutEffect(() => {
    const line = thread.current;
    if (!line || !target || !size || !focus || view !== "istif") return;
    const a = project(target, target.leaves[0], focus, size.height);
    const b = project(target, target.leaves[count - 1], focus, size.height);
    for (const [k, v] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })) line.setAttribute(k, v.toFixed(1));
  }, [focus, target, size, view, count, settled]);

  useEffect(() => {
    if (!playing) return;
    // Saniyede birden az geçiş: titreme sınırının (saniyede 3) çok altında.
    const timer = setInterval(() => {
      instant.current = true;
      setSecond((v) => !v);
    }, 1_100);
    return () => clearInterval(timer);
  }, [playing]);

  const onMap = useCallback(
    (m: MapLibre | null) => {
      map.current = m;
      if (m && now.current) paint(now.current);
    },
    [paint]
  );

  const move = (change: () => void) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm) setSettled(false);
    change();
  };
  const pick = (next: View) => {
    if (next === view) return;
    move(() => {
      setView(next);
      setSecond(false);
      setPlaying(false);
      setSolo(null);
      setFocus(null);
    });
  };
  // Aynı kaynak iki tarafa seçilirse taraflar yer değiştirir: kaynak kendisiyle karşılaştırılamaz.
  const choose = (side: "left" | "right", key: string) => {
    instant.current = true;
    const [l, r] = [frames[left].key, frames[right].key];
    if (side === "left") {
      if (key === r) setRightKey(l);
      setLeftKey(key);
    } else {
      if (key === l) setLeftKey(r);
      setRightKey(key);
    }
  };
  // Dönüştürülmüş yaprakta offsetX yaprağın kendi düzlemindedir: eğik istifte de doğru noktayı verir.
  const follow = (e: PointerEvent<HTMLDivElement>) =>
    setFocus({ x: clamp((e.nativeEvent.offsetX / BASE) * 100), y: clamp((e.nativeEvent.offsetY / BASE) * 100) });
  const steer = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 3;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!by) return;
    e.preventDefault();
    setFocus({ x: clamp(at.x + by[0]), y: clamp(at.y + by[1]) });
  };

  const active = VIEWS.find((v) => v.id === view)!;
  const lens = { transform: `scale(${zoom})`, transformOrigin: `${at.x}% ${at.y}%` };
  const rect = target && { x: target.cx - target.leaves[left].s / 2, y: target.cy - target.leaves[left].s / 2, s: target.leaves[left].s };
  const dark = flat || !place;

  const chips = (
    <ul className={cn("flex gap-2", wide && "flex-col")} aria-label="Kaynaklar">
      {[...frames].reverse().map((f) => (
        <li key={f.key} className="min-w-0">
          <button
            type="button"
            aria-pressed={solo === f.key}
            title={solo === f.key ? "Bütün yaprakları göster" : `Yalnız ${f.short} yaprağını göster`}
            onClick={() => move(() => setSolo((s) => (s === f.key ? null : f.key)))}
            className={cn(
              "press flex min-h-11 w-full items-center gap-2 rounded-full bg-surface p-1.5 pr-4 text-left shadow-float hover:bg-tint",
              solo === f.key && "bg-ink text-white hover:bg-deep"
            )}
          >
            <Loupe src={f.src} at={at} className={wide ? "size-16" : "size-10"} />
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">{f.short}</span>
              {f.flag && wide && <span className={cn("block text-xs", solo === f.key ? "text-white/80" : "text-muted")}>{f.flag}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );

  const spin = (
    <div className={cn("flex", wide && "absolute bottom-28 left-6 z-10 rounded-md bg-surface shadow-float")}>
      <IconButton label="Sahneyi sola döndür" onClick={() => move(() => setTurn((t) => t - 45))}>
        <RotateCcw className="size-5" aria-hidden />
      </IconButton>
      <IconButton label="Sahneyi sağa döndür" onClick={() => move(() => setTurn((t) => t + 45))}>
        <RotateCw className="size-5" aria-hidden />
      </IconButton>
    </div>
  );

  const toolbar = (
    <div
      className={cn(
        "text-ink",
        wide ? "absolute inset-x-6 bottom-5 z-10 flex items-center gap-2 rounded-lg bg-surface p-2 shadow-float" : "space-y-2 bg-surface p-3",
        layout === "inline" && "rounded-b-lg bg-tint"
      )}
    >
      <Choices
        legend="Bakış"
        name={`${id}-bakis`}
        options={views.map((v) => ({ value: v.id, label: v.label, Icon: v.Icon }))}
        value={view}
        onChange={pick}
        stacked={!wide}
      />
      <div className={cn("flex items-center gap-2", wide ? "ml-auto" : "justify-between")}>
        {!wide && !flat && spin}
        {view !== "istif" && (view !== "yan" || !wide) && frames.length > 2 && (
          <div className="flex min-w-0 flex-1 gap-2">
            <SourceSelect label={leftLabel} value={frames[left].key} frames={frames} onChange={(k) => choose("left", k)} />
            <SourceSelect label={rightLabel} value={frames[right].key} frames={frames} onChange={(k) => choose("right", k)} />
          </div>
        )}
        <Choices
          legend="Büyütme"
          name={`${id}-buyutme`}
          options={ZOOMS.map((z) => ({ value: z, label: `${z}×` }))}
          value={zoom}
          onChange={setZoom}
        />
      </div>
    </div>
  );

  const canvas = (
    <div
      ref={stage}
      className={cn(
        "relative overflow-hidden",
        layout === "page" && "h-[34rem] lg:h-[max(40rem,min(100dvh,62rem))]",
        layout === "dock" && "h-[25rem] rounded-t-lg",
        layout === "inline" && "h-[min(34rem,120vw)] rounded-t-lg",
        dark ? "on-dark bg-deep" : "bg-ground"
      )}
    >
      {place && (
        <>
          <Zemin lat={place.lat} lng={place.lng} tilt={TILT} turn={HOME_TURN} reach={layout === "page" ? { x: 1400, y: 1400 } : { x: 700, y: 700 }} />
          {/* Telefonda zemin hazır kabartmadır: canlı harita yavaş cihazda bir saniyeye yakın iş demek. */}
          {layout === "page" && wide && idle && <ZeminHarita onMap={onMap} />}
        </>
      )}
      <div ref={dim} aria-hidden className="absolute inset-0 bg-deep" style={{ opacity: initialView === "istif" ? 0 : 1 }} />

      <div
        role="group"
        tabIndex={view === "perde" || view === "degistir" ? -1 : 0}
        aria-label={
          view === "fark"
            ? `${frames[left].label} ile ${frames[right].label} arasındaki piksel farkı. Büyütülen noktayı ok tuşlarıyla gezdirin.`
            : "Karolar. Nişanı ok tuşlarıyla gezdirin."
        }
        onKeyDown={steer}
        onPointerLeave={(e) => e.pointerType === "mouse" && zoom === 1 && setFocus(null)}
        className="absolute inset-0 isolate outline-offset-[-6px]"
        style={{ perspective: size ? cameraDistance(size.height) : undefined }}
      >
        {frames.map((f, i) => {
          const visible = view === "istif" || view === "yan" ? target?.leaves[i].o !== 0 : i === left || i === right;
          return (
            <div
              key={f.key}
              ref={(el) => {
                leaves.current[i] = el;
              }}
              aria-hidden={!visible || undefined}
              onPointerMove={follow}
              onPointerDown={follow}
              className={cn(
                "leaf left-0 top-0 cursor-crosshair touch-pan-y overflow-hidden !transition-none",
                i === 0 && view === "istif" && "leaf-base",
                !visible && "pointer-events-none"
              )}
              style={{
                width: BASE,
                height: BASE,
                opacity: 0,
                zIndex: view === "istif" || view === "yan" ? i : i === right ? 2 : i === left ? 1 : 0,
                mixBlendMode: view === "fark" && settled && i === right ? "difference" : undefined,
              }}
            >
              <span className="pointer-events-none absolute inset-0">
                <Tile
                  src={f.src}
                  alt={f.alt}
                  sizes={layout === "page" ? "704px" : "512px"}
                  priority={layout === "page"}
                  style={{ ...lens, imageRendering: view === "istif" && zoom === 1 ? "auto" : undefined }}
                />
                {focus && (view === "istif" || view === "yan") && (
                  <span
                    className="absolute -ml-3.5 -mt-3.5 size-7 rounded-full border-[3px] border-white shadow-[0_0_0_2px_#0B3440,inset_0_0_0_2px_#0B3440]"
                    style={{ left: `${focus.x}%`, top: `${focus.y}%`, transform: "scale(var(--ters))" }}
                  />
                )}
              </span>
            </div>
          );
        })}
      </div>

      {focus && view === "istif" && settled && solo === null && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
          <line ref={thread} stroke="#fff" strokeWidth="3" strokeDasharray="1 7" strokeLinecap="round" />
        </svg>
      )}

      {settled && target && rect && flat && (
        <div className="kare-belir pointer-events-none absolute inset-0">
          {view === "yan" &&
            frames.map((f, i) => {
              const l = target.leaves[i];
              if (l.o === 0) return null;
              return (
                <p
                  key={f.key}
                  className="absolute truncate text-sm text-white"
                  style={{ left: target.cx + l.x - l.s / 2, top: target.cy + l.y - l.s / 2 - CAPTION + 6, width: l.s }}
                >
                  <span className="font-semibold">{f.label}</span>
                  {f.flag && <span className="text-white/80"> · {f.flag}</span>}
                </p>
              );
            })}
          {view === "perde" && (
            <Curtain
              rect={rect}
              split={split}
              left={frames[left]}
              right={frames[right]}
              onSplit={(v, held) => {
                dragging.current = held;
                instant.current = true;
                setSplit(clamp(v));
              }}
              onRelease={() => {
                dragging.current = false;
              }}
            />
          )}
          {view === "fark" && <Tag rect={rect}>{`${frames[left].short} ve ${frames[right].short} farkı`}</Tag>}
          {view === "degistir" && (
            <>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  instant.current = true;
                  setSecond((v) => !v);
                }}
                aria-label={`Şu an ${(second ? frames[right] : frames[left]).label}. Diğer kaynağa geç.`}
                className="pointer-events-auto absolute outline-offset-4"
                style={{ left: rect.x, top: rect.y, width: rect.s, height: rect.s }}
              />
              <Tag rect={rect}>{(second ? frames[right] : frames[left]).short}</Tag>
              <IconButton
                label={playing ? "Durdur" : "Oynat"}
                onClick={() => setPlaying((p) => !p)}
                className="pointer-events-auto absolute bg-surface shadow-float"
                style={{ left: rect.x + rect.s - 56, top: rect.y + rect.s - 56 }}
              >
                {playing ? <Pause className="size-5" aria-hidden /> : <Play className="size-5" aria-hidden />}
              </IconButton>
            </>
          )}
        </div>
      )}

      {!flat && (
        <>
          <div className={cn("absolute z-10", wide ? "left-6 top-24" : "inset-x-3 bottom-3 overflow-x-auto pb-1")}>{chips}</div>
          {wide && spin}
        </>
      )}
      {wide && panel && (
        <div key={String(compact)} className={cn("kare-belir absolute z-10", compact ? "left-1/2 top-5 -translate-x-1/2" : "bottom-28 right-6 top-24 flex w-[26.5rem] items-center")}>
          {panel(compact)}
        </div>
      )}
      {wide && toolbar}
    </div>
  );

  return (
    <div>
      {canvas}
      {!wide && toolbar}
      <p className={cn("text-xs text-muted", layout === "page" ? "mx-auto max-w-page px-5 pt-3 lg:px-6" : "pt-2")}>
        {active.hint}
        {credits && <span className="block pt-1">{credits}</span>}
      </p>
      {!wide && panel && <div className="px-5 pt-6">{panel(false)}</div>}
    </div>
  );
}

// ── Parçalar ──────────────────────────────────────────────────────────────

type Rect = { x: number; y: number; s: number };

function Tag({ rect, side = "left", children }: { rect: Rect; side?: "left" | "right"; children: ReactNode }) {
  return (
    <span
      className={cn("absolute rounded-full bg-deep px-3 py-1 text-sm font-semibold text-white", side === "right" && "-translate-x-full")}
      style={{ left: side === "left" ? rect.x + 12 : rect.x + rect.s - 12, top: rect.y + 12 }}
    >
      {children}
    </span>
  );
}

function Curtain({
  rect,
  split,
  left,
  right,
  onSplit,
  onRelease,
}: {
  rect: Rect;
  split: number;
  left: Frame;
  right: Frame;
  onSplit: (value: number, held: boolean) => void;
  onRelease: () => void;
}) {
  const held = useRef(false);
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onSplit(((e.clientX - box.left) / box.width) * 100, true);
  };
  const stop = () => {
    held.current = false;
    onRelease();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    const next = {
      ArrowLeft: split - step,
      ArrowDown: split - step,
      ArrowRight: split + step,
      ArrowUp: split + step,
      PageDown: split - 20,
      PageUp: split + 20,
      Home: 0,
      End: 100,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onSplit(next, false);
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={`Perde: solda ${left.label}, sağda ${right.label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(split)}
      aria-valuetext={`%${Math.round(split)} ${left.short}, %${100 - Math.round(split)} ${right.short}`}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        held.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag(e);
      }}
      onPointerMove={(e) => held.current && drag(e)}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      className="pointer-events-auto absolute cursor-col-resize touch-pan-y select-none outline-offset-4"
      style={{ left: rect.x, top: rect.y, width: rect.s, height: rect.s }}
    >
      <Tag rect={{ x: 0, y: 0, s: rect.s }}>{left.short}</Tag>
      <Tag rect={{ x: 0, y: 0, s: rect.s }} side="right">
        {right.short}
      </Tag>
      <span className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-white" style={{ left: `${split}%` }}>
        <span className="absolute left-1/2 top-1/2 flex size-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-ink shadow-pill">
          <SplitSquareHorizontal className="size-5" aria-hidden />
        </span>
      </span>
    </div>
  );
}

/** Nişanın altındaki parçanın büyütülmüş hali: kaynakların ayrıntı farkı burada okunur. */
function Loupe({ src, at, className }: { src: string; at: { x: number; y: number }; className: string }) {
  const url = resolveMediaUrl(src);
  const zoom = 9;
  const shift = (p: number) => Math.min(100, Math.max(0, ((p * zoom) / 100 - 0.5) / (zoom - 1)) * 100);
  return (
    <span
      aria-hidden
      className={cn("tile-image shrink-0 rounded-full bg-tint", className)}
      style={url ? { backgroundImage: `url("${url}")`, backgroundSize: `${zoom * 100}%`, backgroundPosition: `${shift(at.x)}% ${shift(at.y)}%` } : undefined}
    />
  );
}

function Choices<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
  stacked,
}: {
  legend: string;
  name: string;
  options: { value: T; label: string; Icon?: typeof Layers }[];
  value: T;
  onChange: (value: T) => void;
  /** Dar ekran: simge üstte, ad altta, eşit genişlik. */
  stacked?: boolean;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{legend}</legend>
      <div className={cn("flex gap-1", stacked && "[&>*]:flex-1")}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "press relative flex min-h-11 cursor-pointer items-center justify-center whitespace-nowrap rounded-md font-semibold",
              stacked ? "flex-col gap-1 px-1 py-2 text-xs" : "gap-2 px-3 text-sm xl:px-4",
              "has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sea",
              o.value === value ? "bg-ink text-white" : "hover:bg-tint"
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {o.Icon && <o.Icon className="size-[1.125rem]" aria-hidden />}
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SourceSelect({ label, value, frames, onChange }: { label: string; value: string; frames: Frame[]; onChange: (key: string) => void }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="press min-h-11 min-w-0 flex-1 cursor-pointer rounded-md bg-tint px-3 text-sm font-semibold hover:bg-rule"
    >
      {frames.map((f) => (
        <option key={f.key} value={f.key}>
          {f.short}
        </option>
      ))}
    </select>
  );
}

/** Sayfa yüklenip tarayıcı boşa çıkınca doğru olur: canlı harita zemini ilk boyamayla yarışmaz. */
function useIdle(): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      timer = setTimeout(() => setIdle(true), 400);
    };
    if (document.readyState === "complete") wait();
    else window.addEventListener("load", wait, { once: true });
    return () => {
      window.removeEventListener("load", wait);
      clearTimeout(timer);
    };
  }, []);
  return idle;
}
