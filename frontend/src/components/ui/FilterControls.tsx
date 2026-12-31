"use client";

import { CATEGORIES, CATEGORY_ORDER, DETECTOR_CATEGORIES, DETECTOR_OFF_HINT } from "@/lib/domain";
import { formatCount } from "@/lib/format";
import { BASELINE_P99_SCORE } from "@/lib/score";
import type { AnomalyCategory, StatsResponse } from "@/lib/types";
import { CategoryGlyph } from "./CategoryMark";

/** Kategori onay kutuları; dedektörü kapalı kurulumda "0" yerine neden dolmadığı yazılır. */
export function CategoryFilter({
  selected,
  onToggle,
  stats,
}: {
  selected: readonly AnomalyCategory[];
  onToggle: (category: AnomalyCategory) => void;
  stats: StatsResponse | undefined;
}) {
  const detectorOff = stats?.building_detector_enabled === false;
  const count = (c: AnomalyCategory) => stats?.by_category.find((x) => x.category === c)?.count ?? 0;
  return (
    <fieldset>
      <legend className="type-label mb-1">Kategori</legend>
      {CATEGORY_ORDER.map((c) => (
        <CheckRow key={c} checked={selected.includes(c)} onChange={() => onToggle(c)}>
          <CategoryGlyph category={c} />
          <span className="flex-1">{CATEGORIES[c].label}</span>
          {detectorOff && DETECTOR_CATEGORIES.has(c) && count(c) === 0 ? (
            <span className="border border-rule-strong px-1.5 text-xs text-muted" title={DETECTOR_OFF_HINT}>
              Kapalı
            </span>
          ) : (
            <span className="type-data text-muted">{stats ? formatCount(count(c)) : "—"}</span>
          )}
        </CheckRow>
      ))}
      {detectorOff && <p className="mt-1 text-xs text-muted">{DETECTOR_OFF_HINT}</p>}
    </fieldset>
  );
}

export function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm hover:bg-rule/40 lg:min-h-9">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 accent-ink" />
      {children}
    </label>
  );
}

export function ScoreFilter({ id, value, onChange }: { id: string; value: number; onChange: (value: number) => void }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="type-label">
          En düşük puan
        </label>
        <output htmlFor={id} className="type-data">
          {value}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range"
      />
      <p className="text-xs text-muted">
        Sıradan yerlerin %99&apos;u {BASELINE_P99_SCORE}&apos;nin altında kalır. Kayıtlı bulgular bu çizginin üstündedir.
      </p>
    </div>
  );
}
