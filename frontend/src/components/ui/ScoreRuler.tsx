import { BASELINE_P99_SCORE, formatRulerLabel, isUnusual } from "@/lib/score";
import { cn } from "@/lib/cn";

/** 0-100 cetveli: deniz rengi sıradan aralık, çizgiyi geçen bölüm işaret rengi. */
export function ScoreRuler({ score, labels = false, className }: { score: number; labels?: boolean; className?: string }) {
  const at = Math.min(100, Math.max(0, score));
  return (
    <div className={className}>
      <div role="img" aria-label={formatRulerLabel(score)} className="relative h-3">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-rule">
          <div className="absolute inset-y-0 left-0 bg-sea" style={{ width: `${Math.min(at, BASELINE_P99_SCORE)}%` }} />
          {isUnusual(at) && (
            <div className="absolute inset-y-0 bg-mark-bright" style={{ left: `${BASELINE_P99_SCORE}%`, width: `${at - BASELINE_P99_SCORE}%` }} />
          )}
        </div>
        <div className="absolute -inset-y-1.5 w-[3px] -translate-x-1/2 rounded-full bg-ink" style={{ left: `${BASELINE_P99_SCORE}%` }} />
      </div>
      {labels && (
        <div className="relative mt-3 flex justify-between text-xs text-muted" aria-hidden>
          <span>Sıradan yerler</span>
          <span className={cn("absolute left-1/2 -translate-x-1/2 font-semibold text-ink")}>50 çizgisi</span>
          <span>Sıra dışı</span>
        </div>
      )}
    </div>
  );
}
