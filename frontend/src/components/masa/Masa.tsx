"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "@/components/ui/Button";
import { Tile } from "./Tile";

export interface Frame {
  key: string;
  label: string;
  short: string;
  src: string;
  alt: string;
  /** Karonun üstündeki kısa işaret, ör. "En bulanık". */
  flag?: string | null;
}

type View = "yan" | "perde" | "fark" | "degistir";

const VIEWS: { id: View; label: string; hint: string }[] = [
  { id: "yan", label: "Yan yana", hint: "Bir karonun üstünde gezin: nişan bütün kaynaklarda aynı noktayı gösterir." },
  { id: "perde", label: "Perde", hint: "Ayırıcıyı sürükleyin ya da ok tuşlarını kullanın." },
  { id: "fark", label: "Fark", hint: "Siyah: iki kaynakta aynı. Ne kadar parlaksa o kadar farklı." },
  { id: "degistir", label: "Değiştir", hint: "Karoya basın ya da oynatın: aynı kalan durur, değişen göze çarpar." },
];

const ZOOMS = [1, 2, 4] as const;
const CENTER = { x: 50, y: 50 };
const clamp = (v: number) => Math.min(100, Math.max(0, v));

interface MasaProps {
  frames: Frame[];
  /** Başlangıçta karşılaştırılacak iki karonun anahtarları. */
  pair?: [string, string] | null;
  initialView?: View;
  /** Dar panelde karolar küçülür, denetimler sarar. */
  dense?: boolean;
  leftLabel?: string;
  rightLabel?: string;
}

/** Işıklı masa: aynı yerin karolarını dört ayrı bakışla karşılaştırır. */
export function Masa({
  frames,
  pair,
  initialView = "yan",
  dense = false,
  leftLabel = "Birinci kaynak",
  rightLabel = "İkinci kaynak",
}: MasaProps) {
  const id = useId();
  const [view, setView] = useState<View>(initialView);
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const [focus, setFocus] = useState<{ x: number; y: number } | null>(null);
  const [leftKey, setLeftKey] = useState(pair?.[0] ?? frames[0]?.key);
  const [rightKey, setRightKey] = useState(pair?.[1] ?? frames[1]?.key);

  if (frames.length < 2) {
    return (
      <div className="space-y-2">
        {frames[0] && (
          <div className="relative aspect-square max-w-sm overflow-hidden bg-ink">
            <Tile src={frames[0].src} alt={frames[0].alt} sizes="384px" />
          </div>
        )}
        <p className="text-sm text-muted">Karşılaştırma için en az iki kaynağın karosu gerekir.</p>
      </div>
    );
  }

  const left = frames.find((f) => f.key === leftKey) ?? frames[0];
  const right = frames.find((f) => f.key === rightKey && f.key !== left.key) ?? frames.find((f) => f.key !== left.key)!;
  const at = focus ?? CENTER;
  const lens = { transform: `scale(${zoom})`, transformOrigin: `${at.x}% ${at.y}%` };
  const active = VIEWS.find((v) => v.id === view)!;
  const sizes = dense ? "560px" : "(max-width: 1024px) 100vw, 640px";

  const follow = (e: PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setFocus({ x: clamp(((e.clientX - box.left) / box.width) * 100), y: clamp(((e.clientY - box.top) / box.height) * 100) });
  };
  const steer = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 3;
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!move) return;
    e.preventDefault();
    setFocus({ x: clamp(at.x + move[0]), y: clamp(at.y + move[1]) });
  };

  // Aynı kaynak iki tarafa seçilirse taraflar yer değiştirir: kaynak kendisiyle karşılaştırılamaz.
  const choose = (side: "left" | "right", key: string) => {
    if (side === "left") {
      if (key === right.key) setRightKey(left.key);
      setLeftKey(key);
    } else {
      if (key === left.key) setLeftKey(right.key);
      setRightKey(key);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-ink py-1">
        <Choices
          legend="Bakış"
          name={`${id}-view`}
          options={VIEWS.map((v) => ({ value: v.id, label: v.label }))}
          value={view}
          onChange={setView}
        />
        <Choices
          legend="Büyütme"
          name={`${id}-zoom`}
          options={ZOOMS.map((z) => ({ value: z, label: `${z}×` }))}
          value={zoom}
          onChange={setZoom}
          className="flex w-full items-center justify-between border-t border-rule pt-1 sm:ml-auto sm:w-auto sm:border-0 sm:pt-0"
          showLegend
        />
      </div>

      {view !== "yan" && (frames.length > 2 || dense) && (
        <div className="grid grid-cols-2 gap-3 pt-3">
          <SourceSelect id={`${id}-l`} label={leftLabel} value={left.key} frames={frames} onChange={(k) => choose("left", k)} />
          <SourceSelect id={`${id}-r`} label={rightLabel} value={right.key} frames={frames} onChange={(k) => choose("right", k)} />
        </div>
      )}

      <p className="py-2 text-xs text-muted">{active.hint}</p>

      {view === "yan" && (
        <div
          role="group"
          tabIndex={0}
          aria-label="Karolar yan yana. Nişanı ok tuşlarıyla gezdirin."
          onKeyDown={steer}
          className={cn("grid gap-x-1 gap-y-3", frames.length >= 3 ? "grid-cols-3" : "grid-cols-2")}
        >
          {frames.map((frame, i) => (
            <figure key={frame.key} className="min-w-0">
              <div
                className="relative aspect-square cursor-crosshair touch-pan-y overflow-hidden bg-ink"
                onPointerMove={follow}
                onPointerDown={follow}
                onPointerLeave={(e) => e.pointerType === "mouse" && zoom === 1 && setFocus(null)}
              >
                <Tile src={frame.src} alt={frame.alt} sizes={sizes} style={lens} priority={!dense && i < 3} />
                {focus && <Crosshair at={focus} />}
              </div>
              <FrameCaption frame={frame} />
            </figure>
          ))}
        </div>
      )}

      {view === "perde" && (
        <Curtain left={left} right={right} lens={lens} sizes={sizes} dense={dense} />
      )}

      {view === "fark" && (
        <Stage dense={dense}>
          <div
            tabIndex={0}
            role="group"
            aria-label={`${left.label} ile ${right.label} arasındaki piksel farkı`}
            onKeyDown={steer}
            onPointerMove={follow}
            onPointerDown={follow}
            className="relative isolate aspect-square cursor-crosshair touch-pan-y overflow-hidden bg-ink"
          >
            <Tile src={left.src} alt={left.alt} sizes={sizes} style={lens} />
            <Tile src={right.src} alt={right.alt} sizes={sizes} className="mix-blend-difference" style={lens} />
          </div>
          <PairCaption left={left} right={right} />
        </Stage>
      )}

      {view === "degistir" && <Blink left={left} right={right} lens={lens} sizes={sizes} dense={dense} />}
    </div>
  );
}

// ── Bakışlar ──────────────────────────────────────────────────────────────

type PairProps = { left: Frame; right: Frame; lens: React.CSSProperties; sizes: string; dense: boolean };

function Stage({ dense, children }: { dense: boolean; children: React.ReactNode }) {
  return <div className={dense ? undefined : "mx-auto max-w-[40rem]"}>{children}</div>;
}

function Curtain({ left, right, lens, sizes, dense }: PairProps) {
  const [split, setSplit] = useState(50);
  const dragging = useRef(false);

  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setSplit(clamp(((e.clientX - box.left) / box.width) * 100));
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
    setSplit(clamp(next));
  };
  const stop = () => {
    dragging.current = false;
  };

  return (
    <Stage dense={dense}>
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
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => dragging.current && drag(e)}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        className="relative aspect-square cursor-col-resize touch-pan-y select-none overflow-hidden bg-ink"
      >
        <Tile src={left.src} alt={left.alt} sizes={sizes} style={lens} />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${split}%)` }}>
          <Tile src={right.src} alt={right.alt} sizes={sizes} style={lens} />
        </div>
        <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${split}%` }}>
          <span className="absolute left-1/2 top-1/2 flex h-11 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1 bg-white">
            <span className="h-4 w-px bg-ink" />
            <span className="h-4 w-px bg-ink" />
          </span>
        </div>
        <ImageTag className="left-0 top-0">{left.short}</ImageTag>
        <ImageTag className="right-0 top-0">{right.short}</ImageTag>
      </div>
      <PairCaption left={left} right={right} />
    </Stage>
  );
}

function Blink({ left, right, lens, sizes, dense }: PairProps) {
  const [second, setSecond] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    // Saniyede birden az geçiş: titreme sınırının (saniyede 3) çok altında.
    const timer = setInterval(() => setSecond((v) => !v), 1_100);
    return () => clearInterval(timer);
  }, [playing]);

  const shown = second ? right : left;
  return (
    <Stage dense={dense}>
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setSecond((v) => !v);
          }}
          aria-label={`Şu an ${shown.label}. Diğer kaynağa geç.`}
          className="relative block aspect-square w-full overflow-hidden bg-ink"
        >
          <Tile src={left.src} alt="" sizes={sizes} style={lens} />
          <Tile src={right.src} alt="" sizes={sizes} style={lens} className={second ? undefined : "opacity-0"} />
          <ImageTag className="left-0 top-0">{shown.short}</ImageTag>
        </button>
        <IconButton
          label={playing ? "Durdur" : "Oynat"}
          onClick={() => setPlaying((p) => !p)}
          className="absolute bottom-0 right-0 rounded-none bg-ink text-white hover:bg-ink-soft"
        >
          {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
        </IconButton>
      </div>
      <PairCaption left={left} right={right} />
    </Stage>
  );
}

// ── Parçalar ──────────────────────────────────────────────────────────────

function Crosshair({ at }: { at: { x: number; y: number } }) {
  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden>
      <span className="absolute inset-y-0 w-px bg-mark-light/80" style={{ left: `${at.x}%` }} />
      <span className="absolute inset-x-0 h-px bg-mark-light/80" style={{ top: `${at.y}%` }} />
      <span
        className="absolute size-6 -translate-x-1/2 -translate-y-1/2 border-2 border-mark-light"
        style={{ left: `${at.x}%`, top: `${at.y}%` }}
      />
    </span>
  );
}

function ImageTag({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn("type-label absolute bg-ink px-2 py-1 text-white", className)}>{children}</span>;
}

function FrameCaption({ frame }: { frame: Frame }) {
  return (
    <figcaption className="pt-1.5 text-xs">
      <span className="font-semibold">{frame.label}</span>
      {frame.flag && <span className="block text-mark">{frame.flag}</span>}
    </figcaption>
  );
}

function PairCaption({ left, right }: { left: Frame; right: Frame }) {
  return (
    <p className="pt-1.5 text-xs">
      <span className="font-semibold">{left.label}</span> <span className="text-muted">ve</span>{" "}
      <span className="font-semibold">{right.label}</span>
    </p>
  );
}

function Choices<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
  className,
  showLegend,
}: {
  legend: string;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  /** Dar ekranda kendi satırına düşen grup adını görünür taşır. */
  showLegend?: boolean;
}) {
  return (
    <fieldset className={className}>
      <legend className="sr-only">{legend}</legend>
      {showLegend && (
        <span className="type-label text-muted sm:hidden" aria-hidden>
          {legend}
        </span>
      )}
      <div className="flex">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "type-label relative flex min-h-11 cursor-pointer items-center px-3 transition-colors",
              "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ink",
              o.value === value ? "bg-ink text-white" : "text-ink hover:bg-rule/50"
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
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SourceSelect({
  id,
  label,
  value,
  frames,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  frames: Frame[];
  onChange: (key: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="type-label mb-1 block">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full rounded border border-rule-strong bg-raised px-2 text-sm hover:border-ink"
      >
        {frames.map((f) => (
          <option key={f.key} value={f.key}>
            {f.label}
          </option>
        ))}
      </select>
    </div>
  );
}
