import type { AnomalyDetail, ScoreBreakdown } from "@/lib/types";
import { formatScore } from "@/lib/format";
import { BASELINE_P99_SCORE } from "@/lib/score";
import { ScoreRuler } from "@/components/ui/ScoreRuler";
import { Section } from "./Section";

/** Neden işaretlendi: açıklama, ölçülen sinyaller ve puana katılmayanlar gerekçesiyle. */
export function Reasons({ detail }: { detail: AnomalyDetail }) {
  const meta = detail.meta_data ?? {};
  const b = meta.score_breakdown;
  return (
    <Section id={`neden-${detail.id}`} title="Neden işaretlendi">
      {detail.description && <p className="mb-4 max-w-prose">{detail.description}</p>}
      {b && (
        <div className="divide-y divide-rule border-y border-rule">
          <Signal
            label="Piksel farkı"
            score={b.pixel_diff_score}
            measured={b.raw_max_diff != null ? `En farklı iki karo %${formatScore(b.raw_max_diff)} farklı.` : null}
            ordinary={b.raw_max_diff_p90 != null ? `%${formatScore(b.raw_max_diff_p90)}` : null}
          />
          <Signal
            label="Bulanıklık farkı"
            score={b.blur_censorship_score}
            measured={b.raw_censorship != null ? `Ham skor ${formatScore(b.raw_censorship)}.` : null}
            ordinary={b.raw_censorship_p90 != null ? formatScore(b.raw_censorship_p90) : null}
          />
          {(b.inactive_signals ?? []).map((reason) => {
            const text = inactiveSignal(reason);
            return (
              <div key={reason} className="py-3">
                <h3 className="type-label flex items-baseline justify-between gap-3">
                  {text.label} <span className="font-normal text-muted">{text.state}</span>
                </h3>
                <p className="mt-1 max-w-prose text-xs text-muted">{text.why}</p>
              </div>
            );
          })}
        </div>
      )}
      {meta.reasons && meta.reasons.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-4 text-sm marker:text-rule-strong">
          {meta.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Signal({
  label,
  score,
  measured,
  ordinary,
}: {
  label: string;
  score: number;
  measured: string | null;
  ordinary: string | null;
}) {
  return (
    <div className="py-3">
      <h3 className="type-label flex items-baseline justify-between gap-3">
        {label}
        <span className={score > BASELINE_P99_SCORE ? "type-data text-mark" : "type-data text-muted"}>{formatScore(score)}</span>
      </h3>
      <ScoreRuler score={score} size="sm" className="mt-2" />
      {measured && (
        <p className="mt-1.5 text-xs text-muted">
          {measured}
          {ordinary && ` Sıradan yerlerin %90'ında en fazla ${ordinary}.`}
        </p>
      )}
    </div>
  );
}

/** API'nin "sinyal: neden" metni teknik; kullanıcıya nedenin kendisi anlatılır. */
export function inactiveSignal(reason: NonNullable<ScoreBreakdown["inactive_signals"]>[number]): {
  label: string;
  state: string;
  why: string;
} {
  if (reason.startsWith("geospatial"))
    return {
      label: "OSM ile görüntü karşılaştırması",
      state: "Kapalı",
      why: "Hava görüntüsünde bina tanıyan bir model tanımlı değil. Genel amaçlı model yukarıdan bina tanımaz; sonuç uydurma olurdu.",
    };
  if (reason.startsWith("historical"))
    return {
      label: "Yıllar içindeki değişim",
      state: "Puana katılmaz",
      why: "Ölçüldü ve ayırt etmediği görüldü: 60 sıradan konumun yarısından fazlası bu ölçekte tavana (100) çıkıyor. Arşiv görüntüleri kanıt olarak ayrıca gösterilir.",
    };
  const [label, ...rest] = reason.split(":");
  return { label: label.trim(), state: "Kapalı", why: rest.join(":").trim() };
}
