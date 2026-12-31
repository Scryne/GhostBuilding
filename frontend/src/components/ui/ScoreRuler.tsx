import { BASELINE_P99_SCORE, describeScore, formatRulerLabel } from "@/lib/score";
import { formatScore } from "@/lib/format";
import { cn } from "@/lib/cn";

/** 0–100 cetveli: taranmış alan sıradan yerlerin %99'u, onu aşan bölüm macenta. */
export function ScoreRuler({
  score,
  size = "md",
  ticks = false,
  className,
}: {
  score: number;
  size?: "sm" | "md";
  ticks?: boolean;
  className?: string;
}) {
  const at = Math.min(100, Math.max(0, score));
  const over = Math.max(0, at - BASELINE_P99_SCORE);
  return (
    <div className={className} role="img" aria-label={formatRulerLabel(score)}>
      <div className={cn("relative border-b border-ink", size === "sm" ? "h-2" : "h-4")}>
        <div className="hatch absolute inset-y-0 left-0 opacity-70" style={{ width: `${BASELINE_P99_SCORE}%` }} />
        {over > 0 && (
          <div className="absolute inset-y-0 bg-mark" style={{ left: `${BASELINE_P99_SCORE}%`, width: `${over}%` }} />
        )}
        <div className="absolute -top-1 bottom-0 w-px bg-ink" style={{ left: `${BASELINE_P99_SCORE}%` }} />
        <div className="absolute -top-1 bottom-0 w-[3px] -translate-x-1/2 bg-ink" style={{ left: `${at}%` }} />
      </div>
      {ticks && (
        <div className="type-data relative mt-1 h-5 text-muted" aria-hidden>
          <span className="absolute left-0">0</span>
          <span className="absolute -translate-x-1/2" style={{ left: `${BASELINE_P99_SCORE}%` }}>
            {BASELINE_P99_SCORE}
          </span>
          <span className="absolute right-0">100</span>
        </div>
      )}
    </div>
  );
}

export function ScoreBlock({ score, className }: { score: number; className?: string }) {
  return (
    <div className={className}>
      <p className="flex items-end gap-2">
        <span className="type-figure text-[3.25rem]">{formatScore(score)}</span>
        <span className="pb-0.5 text-sm text-muted">/ 100 anomali puanı</span>
      </p>
      <ScoreRuler score={score} ticks className="mt-4" />
      <p className="mt-1 text-sm">{describeScore(score)}</p>
      <p className="mt-0.5 text-xs text-muted">
        Taralı alan sıradan yerlerdir: ölçülen konumların %99&apos;u {BASELINE_P99_SCORE}&apos;nin altında kalır. Puan olasılık değildir.
      </p>
    </div>
  );
}
