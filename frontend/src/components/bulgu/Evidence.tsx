"use client";

import { METHOD_LABELS, STATUS_LABELS, byProvider, findingSentence, focusPair, providerMeta } from "@/lib/domain";
import { formatCoords, formatCoordsDMS, formatDate } from "@/lib/format";
import { AnomalyCategory, type AnomalyDetail } from "@/lib/types";
import { Masa, type Frame } from "@/components/masa/Masa";
import { CategoryTag } from "@/components/ui/CategoryMark";
import { ScoreBlock } from "@/components/ui/ScoreRuler";
import { Community } from "./Community";
import { Footprints } from "./Footprints";
import { Reasons } from "./Reasons";
import { Row, Rows, Section } from "./Section";
import { Timeline } from "./Timeline";

/** Bulgunun karolarını masanın karelerine çevirir. */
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

/**
 * Bir bulgunun kanıt dosyası. Haritadaki masa (dock) ve /explore/[id] sayfası aynı parçaları
 * kullanır; sayfada karolar tam genişlik alır, gerekçe ile topluluk yan yana durur.
 */
export function Evidence({ detail, layout, onChanged }: { detail: AnomalyDetail; layout: "dock" | "page"; onChanged: () => void }) {
  const dense = layout === "dock";
  const frames = evidenceFrames(detail);
  const Title = dense ? "h2" : "h1";
  const sentence = findingSentence(detail);

  const heading = (
    <div>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <CategoryTag category={detail.category} />
        <span className="text-muted">{STATUS_LABELS[detail.status]}</span>
        {detail.meta_data?.reference_scan && <span className="text-muted">Referans taraması</span>}
      </p>
      <Title className={dense ? "mt-2 text-[1.75rem] font-semibold leading-[1.1] tracking-tight" : "type-display mt-3 max-w-[20ch]"}>
        {sentence}
      </Title>
      <p className="mt-3 text-sm">
        {detail.location_label && <span className="mr-2 font-semibold">{detail.location_label}</span>}
        <span className="type-data text-muted">{formatCoords(detail.lat, detail.lng)}</span>
      </p>
    </div>
  );

  const bench = (
    <section aria-label="Karolar">
      <Masa frames={frames} pair={focusPair(detail)} dense={dense} />
      <p className="mt-2 text-xs text-muted">
        Aynı karo, aynı zoom. Görüntü: {[...new Set(frames.map((f) => providerMeta(f.key).attribution).filter(Boolean))].join(" · ")}
      </p>
    </section>
  );

  const first = detail.images[0];
  const record = (
    <Section id={`kunye-${detail.id}`} title="Künye">
      <Rows>
        <Row label="Koordinat">
          <span className="type-data">{formatCoordsDMS(detail.lat, detail.lng)}</span>
        </Row>
        <Row label="Tespit">{formatDate(detail.detected_at)}</Row>
        {first?.tile_z != null && (
          <Row label="Karo">
            <span className="type-data">
              z{first.tile_z} / {first.tile_x} / {first.tile_y}
            </span>
          </Row>
        )}
        {first && <Row label="Karolar indirildi">{formatDate(first.captured_at)} (çekim tarihi değildir)</Row>}
        {detail.detection_methods && detail.detection_methods.length > 0 && (
          <Row label="Yöntemler">{detail.detection_methods.map((m) => METHOD_LABELS[m] ?? m).join(", ")}</Row>
        )}
        <Row label="Kayıt no">
          <span className="type-data select-all">{detail.id}</span>
        </Row>
      </Rows>
    </Section>
  );

  if (dense) {
    return (
      <div className="space-y-8">
        {heading}
        {bench}
        <ScoreBlock score={detail.confidence_score} />
        <Reasons detail={detail} />
        <Community anomalyId={detail.id} onVoted={onChanged} />
        <Timeline anomalyId={detail.id} dense />
        <Footprints anomalyId={detail.id} />
        {record}
      </div>
    );
  }

  return (
    <div className="space-y-12">
      <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        {heading}
        <ScoreBlock score={detail.confidence_score} />
      </div>
      {bench}
      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <Reasons detail={detail} />
        <Community anomalyId={detail.id} onVoted={onChanged} />
      </div>
      <Timeline anomalyId={detail.id} dense={false} />
      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">
        <Footprints anomalyId={detail.id} />
        {record}
      </div>
    </div>
  );
}
