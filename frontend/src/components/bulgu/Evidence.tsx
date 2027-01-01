"use client";

import Link from "next/link";
import { Check, Copy, Map as MapIcon } from "lucide-react";
import { useState } from "react";
import { METHOD_LABELS, STATUS_LABELS, byProvider, findingSentence, focusPair, providerMeta } from "@/lib/domain";
import { formatCoords, formatCoordsDMS, formatDate, formatScore } from "@/lib/format";
import { isUnusual } from "@/lib/score";
import { AnomalyCategory, type AnomalyDetail } from "@/lib/types";
import { baselineMatches, rankSentence, type Signal } from "@/lib/yerler";
import { cn } from "@/lib/cn";
import { Sahne, type Frame } from "@/components/sahne/Sahne";
import { IconButton, buttonClass } from "@/components/ui/Button";
import { CategoryTag } from "@/components/ui/CategoryMark";
import { ScoreRuler } from "@/components/ui/ScoreRuler";
import { toast } from "@/components/ui/Toast";
import { Community } from "./Community";
import { Footprints } from "./Footprints";
import { KiyasSeridi } from "./KiyasSeridi";
import { Reasons } from "./Reasons";
import { Row, Rows, Section } from "./Section";
import { Timeline } from "./Timeline";

/** Bulgunun karolarını sahnenin yapraklarına çevirir. */
export function evidenceFrames(detail: AnomalyDetail): Frame[] {
  const meta = detail.meta_data ?? {};
  const blurred = meta.most_blurred_provider?.toLowerCase();
  const sharpest = meta.sharpest_provider?.toLowerCase();
  const pair = focusPair(detail);
  const place = detail.location_label ?? formatCoords(detail.lat, detail.lng);
  return byProvider(detail.images).map((img) => {
    const key = img.provider.toLowerCase();
    const p = providerMeta(key);
    const flag =
      key === blurred
        ? "En bulanık"
        : key === sharpest
          ? "En keskin"
          : detail.images.length > 2 && detail.category !== AnomalyCategory.CENSORED_AREA && pair?.includes(key)
            ? "En farklı çift"
            : null;
    return { key, label: p.label, short: p.short, src: img.image_url, alt: `${p.label} karosu, ${place}`, flag };
  });
}

export const creditsFor = (providers: string[]) =>
  `Aynı karo, aynı zoom. Görüntü: ${[...new Set(providers.map((p) => providerMeta(p).attribution).filter(Boolean))].join(" · ")}`;

/** Puanı belirleyen sinyal. */
const leading = (detail: AnomalyDetail): Signal => {
  const b = detail.meta_data?.score_breakdown;
  return b && b.blur_censorship_score > b.pixel_diff_score ? "blur" : "diff";
};

/** Puan ve anlamı; istifin yanında her zaman durur. */
export function ScoreBlock({
  score,
  sentence,
  className,
  figure = true,
}: {
  score: number;
  sentence?: string | null;
  className?: string;
  /** Sayı zaten görünüyorsa (telefonda sahnenin levhası) yalnız cetvel ve anlamı yazılır. */
  figure?: boolean;
}) {
  return (
    <div className={className}>
      {figure && (
        <p className="mb-5 flex items-end gap-3">
          <span className={cn("type-figure text-7xl", isUnusual(score) && "text-mark")}>{formatScore(score)}</span>
          <span className="pb-1 text-sm leading-snug text-muted">
            <span className="block font-semibold text-ink">{isUnusual(score) ? "Sıra dışı" : "Çizginin altında"}</span>
            100 üzerinden
          </span>
        </p>
      )}
      <ScoreRuler score={score} labels />
      {sentence && <p className="mt-4 text-[0.9375rem]">{sentence}</p>}
      <p className="mt-2 text-sm text-muted">Yapraklar bu puan kadar açık durur. Puan, orada bir tesis bulunma olasılığı değildir.</p>
    </div>
  );
}

/**
 * Bir bulgunun kanıt dosyası. Haritadaki panel (dock) ve /explore/[id] sayfası aynı parçaları
 * kullanır; sayfada sahne ilk ekranı kaplar, kanıt altında tam genişlik bantlarla sürer.
 */
export function Evidence({ detail, layout, onChanged }: { detail: AnomalyDetail; layout: "dock" | "page"; onChanged: () => void }) {
  const dense = layout === "dock";
  const frames = evidenceFrames(detail);
  const name = detail.location_label ?? formatCoords(detail.lat, detail.lng);
  const b = detail.meta_data?.score_breakdown;
  const comparable = baselineMatches(detail) && b;
  const signal = leading(detail);
  const rank = comparable ? rankSentence(frames.length, signal, signal === "diff" ? b.raw_max_diff! : b.raw_censorship!) : null;
  const tiles = detail.images.map((i) => ({ provider: i.provider, image_url: i.image_url }));
  const stage = {
    frames,
    pair: focusPair(detail),
    score: detail.confidence_score,
    place: { lat: detail.lat, lng: detail.lng },
    credits: creditsFor(frames.map((f) => f.key)),
  };
  const tags = (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <CategoryTag category={detail.category} />
      <span className="text-muted">{STATUS_LABELS[detail.status]}</span>
      {detail.meta_data?.reference_scan && <span className="text-muted">Referans taraması</span>}
    </p>
  );
  const strip = comparable && (
    <KiyasSeridi
      id={`kiyas-${detail.id}`}
      name={name}
      tiles={tiles}
      score={detail.confidence_score}
      values={{ diff: b.raw_max_diff!, blur: b.raw_censorship! }}
      first={signal}
      dense={dense}
    />
  );

  if (dense) {
    return (
      <div className="space-y-10">
        <div>
          {tags}
          <h2 className="type-title mt-2">{name}</h2>
          <p className="mt-2">{findingSentence(detail)}</p>
        </div>
        <Sahne layout="dock" {...stage} />
        <ScoreBlock score={detail.confidence_score} sentence={rank} />
        {strip}
        <Reasons detail={detail} dense />
        <Community anomalyId={detail.id} onVoted={onChanged} />
        <Timeline anomalyId={detail.id} dense />
        <Footprints anomalyId={detail.id} />
        <Record detail={detail} />
      </div>
    );
  }

  return (
    <>
      <Sahne
        layout="page"
        {...stage}
        panel={(part) =>
          part === "plate" ? (
            <div className="flex items-center justify-between gap-4 rounded-lg bg-surface px-4 py-3 shadow-float">
              <h1 className="line-clamp-2 min-w-0 break-words font-display text-xl font-extrabold leading-[1.15] tracking-tight">{name}</h1>
              <p className="shrink-0 text-right">
                <span className={cn("type-figure block text-3xl leading-none", isUnusual(detail.confidence_score) && "text-mark")}>{formatScore(detail.confidence_score)}</span>
                <span className="mt-1 block text-xs font-semibold">{isUnusual(detail.confidence_score) ? "Sıra dışı" : "Çizginin altında"}</span>
              </p>
            </div>
          ) : part === "compact" ? (
            <div className="flex items-center gap-4 rounded-lg bg-surface px-5 py-3 shadow-float">
              <h1 className="max-w-[30rem] truncate font-display text-lg font-bold">{name}</h1>
              <span className={cn("type-figure text-2xl", isUnusual(detail.confidence_score) && "text-mark")}>{formatScore(detail.confidence_score)}</span>
              <span className="text-sm text-muted">{isUnusual(detail.confidence_score) ? "Sıra dışı" : "Çizginin altında"}</span>
            </div>
          ) : (
            <div className="w-full lg:max-h-full lg:overflow-y-auto lg:rounded-xl lg:bg-surface lg:p-8 lg:shadow-float">
              {tags}
              {part === "full" && <h1 className="type-display mt-3 break-words !text-[clamp(1.9rem,1.5rem+1.2vw,2.6rem)]">{name}</h1>}
              <p className="mt-3 text-lg leading-snug">{findingSentence(detail)}</p>
              <ScoreBlock score={detail.confidence_score} sentence={rank} className="mt-6" figure={part === "full"} />
              <div className="mt-6 flex flex-wrap gap-2">
                <a href={`#topluluk-${detail.id}`} className={buttonClass("primary")}>
                  Oy verin
                </a>
                <Link href={`/gizlenen?a=${detail.id}&lat=${detail.lat}&lng=${detail.lng}&z=15`} className={buttonClass("secondary")}>
                  <MapIcon className="size-4" aria-hidden />
                  Haritada göster
                </Link>
              </div>
            </div>
          )
        }
      />
      {strip && <Band className="pt-14 lg:pt-20">{strip}</Band>}
      <Band className="mt-14 bg-surface py-14 lg:mt-20 lg:py-20">
        <Reasons detail={detail} />
      </Band>
      <Band className="py-14 lg:py-20">
        <Timeline anomalyId={detail.id} dense={false} />
      </Band>
      <Band className="bg-tint py-14 lg:py-20">
        <div className="grid gap-14 lg:grid-cols-2">
          <Community anomalyId={detail.id} onVoted={onChanged} />
          <div className="space-y-14">
            <Footprints anomalyId={detail.id} />
            <Record detail={detail} />
          </div>
        </div>
      </Band>
    </>
  );
}

function Band({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <div className="mx-auto max-w-page px-5 lg:px-10">{children}</div>
    </div>
  );
}

function Record({ detail }: { detail: AnomalyDetail }) {
  const [copied, setCopied] = useState(false);
  const first = detail.images[0];
  const coords = formatCoords(detail.lat, detail.lng, 6);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(coords);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_600);
    } catch {
      toast.error("Kopyalanamadı", { description: `Panoya erişilemedi. Koordinat: ${coords}` });
    }
  };
  return (
    <Section id={`kunye-${detail.id}`} title="Künye">
      <Rows>
        <Row label="Koordinat">
          <span className="flex items-center gap-1">
            <span>
              {formatCoordsDMS(detail.lat, detail.lng)}
              <span className="block text-sm font-normal text-muted">{formatCoords(detail.lat, detail.lng)}</span>
            </span>
            <IconButton label={copied ? "Kopyalandı" : "Koordinatı kopyala"} onClick={() => void copy()}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            </IconButton>
          </span>
        </Row>
        <Row label="Tespit">{formatDate(detail.detected_at)}</Row>
        {first?.tile_z != null && (
          <Row label="Karo">
            z{first.tile_z} / {first.tile_x} / {first.tile_y}
          </Row>
        )}
        {first && <Row label="Karolar indirildi">{formatDate(first.captured_at)} (çekim tarihi değildir)</Row>}
        {detail.detection_methods && detail.detection_methods.length > 0 && (
          <Row label="Yöntemler">{detail.detection_methods.map((m) => METHOD_LABELS[m] ?? m).join(", ")}</Row>
        )}
        <Row label="Kayıt no">
          <span className="select-all">{detail.id}</span>
        </Row>
      </Rows>
    </Section>
  );
}
