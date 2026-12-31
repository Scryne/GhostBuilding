"use client";

import { CATEGORIES, CATEGORY_ORDER, DETECTOR_CATEGORIES, DETECTOR_OFF_HINT } from "@/lib/domain";
import { formatCount } from "@/lib/format";
import { LINE_NOTE } from "@/lib/score";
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
      <legend className="type-heading mb-1">Kategori</legend>
      {CATEGORY_ORDER.map((c) => (
        <CheckRow key={c} checked={selected.includes(c)} onChange={() => onToggle(c)}>
          <CategoryGlyph category={c} />
          <span className="flex-1">{CATEGORIES[c].label}</span>
          {detectorOff && DETECTOR_CATEGORIES.has(c) && count(c) === 0 ? (
            <span className="rounded-full bg-tint px-2.5 py-0.5 text-xs font-semibold text-muted">
              Kapalı
            </span>
          ) : (
            <span className="nums text-muted">{stats ? formatCount(count(c)) : "—"}</span>
          )}
        </CheckRow>
      ))}
      {detectorOff && <p className="mt-1 text-xs text-muted">{DETECTOR_OFF_HINT}</p>}
    </fieldset>
  );
}

export function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="-mx-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-sm px-2 text-[0.9375rem] hover:bg-tint">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-5 accent-sea" />
      {children}
    </label>
  );
}

export function ScoreFilter({ id, value, onChange }: { id: string; value: number; onChange: (value: number) => void }) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="type-heading">
          En düşük puan
        </label>
        <output htmlFor={id} className="type-figure text-xl">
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
        {LINE_NOTE} Kayıtlı bulgular çizginin üstündedir.
      </p>
    </div>
  );
}
