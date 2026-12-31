"use client";

import type { AnomalyDetail, ScoreBreakdown } from "@/lib/types";
import { providerMeta } from "@/lib/domain";
import { formatScore } from "@/lib/format";
import { isUnusual } from "@/lib/score";
import { mostlyTone } from "@/lib/ton";
import { baselineFor, baselineMatches, lineSample, percent, type Baseline } from "@/lib/yerler";
import { ofThem } from "@/lib/ek";
import { cn } from "@/lib/cn";
import { useToneShare } from "@/hooks/useToneShare";
import { ScoreRuler } from "@/components/ui/ScoreRuler";
import { Section } from "./Section";

/** Neden işaretlendi: açıklama, ölçülen sinyaller ve puana katılmayanlar gerekçesiyle. */
export function Reasons({ detail, dense }: { detail: AnomalyDetail; dense?: boolean }) {
  const meta = detail.meta_data ?? {};
  const b = meta.score_breakdown;
  const n = detail.images.length;
  const known = baselineMatches(detail) ? baselineFor(n) : null;
  const pair = (meta.max_diff_pair ?? []).map((p) => providerMeta(p).short).join(" ile ");
  return (
    <Section id={`neden-${detail.id}`} title="Neden işaretlendi">
      <div className={cn("grid gap-x-14 gap-y-8", !dense && "lg:grid-cols-2")}>
        <div className="space-y-5">
          {detail.description && <p className="max-w-prose">{known ? withoutSample(detail.description) : detail.description}</p>}
          <Tone detail={detail} />
          {meta.reasons && meta.reasons.length > 0 && (
            <ul className="list-disc space-y-1.5 pl-5 text-[0.9375rem] marker:text-sea">
              {meta.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          )}
        </div>
        {b && (
          <div className="space-y-7">
            <Signal
              label="Görüntü farkı"
              score={b.pixel_diff_score}
              measured={b.raw_max_diff != null ? `${pair || "En farklı iki karo"}: piksellerin ${percent(b.raw_max_diff)} kadarı farklı.` : null}
              sample={known ? `${capital(lineSample(n, "diff")!)} ${percent(known.diff.p99)} çizgisinin altında kaldı${nine(known, "diff", percent)}.` : b.raw_max_diff_p90 != null && `Sıradan yerlerin onda dokuzu ${percent(b.raw_max_diff_p90)} altında.`}
            />
            <Signal
              label="Bulanıklık farkı"
              score={b.blur_censorship_score}
              measured={b.raw_censorship != null ? `Ölçüm ${formatScore(b.raw_censorship)}.` : null}
              sample={known ? `${capital(lineSample(n, "blur")!)} ${formatScore(known.blur.p99)} çizgisini aşmadı${nine(known, "blur", formatScore)}.` : b.raw_censorship_p90 != null && `Sıradan yerlerin onda dokuzu ${formatScore(b.raw_censorship_p90)} altında.`}
            />
            {(b.inactive_signals ?? []).map((reason) => {
              const text = inactiveSignal(reason);
              return (
                <div key={reason}>
                  <h3 className="type-heading flex items-center justify-between gap-3">
                    {text.label}
                    <span className="shrink-0 rounded-full bg-rule/60 px-3 py-1 font-sans text-xs font-semibold tracking-normal text-ink">{text.state}</span>
                  </h3>
                  <p className="mt-1 max-w-prose text-sm text-muted">{text.why}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Section>
  );
}

/** Kayıttaki açıklama örneklemi "%99" diye anar; sinyaller aynı çizgiyi yer sayısıyla yazdığı için burada tekrarlanmaz. */
export const withoutSample = (text: string) => text.replace(/; sıradan konumların %99'unda %?[\d,.]+ altında/g, "").replace(/ ↔ /g, " ile ");

/** p90 çizgisi, yer sayısıyla: "; 18'i %91,9 ve altında". Çizgiyle aynı şeyi söylüyorsa yazılmaz. */
const nine = (base: Baseline, signal: "diff" | "blur", write: (v: number) => string) => {
  const under = (limit: number) => base.places.filter((p) => p[signal] <= limit).length;
  const { p90, p99 } = base[signal];
  return under(p90) < under(p99) ? `; ${ofThem(under(p90))} ${write(p90)} ve altında` : "";
};

const capital = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);

/** Fark esasen renk tonuysa bunu saklamaz; yalnız gerçekten hesaplanmışsa konuşur. */
function Tone({ detail }: { detail: AnomalyDetail }) {
  const tone = useToneShare(detail);
  if (!tone) return null;
  const [a, b] = (detail.meta_data?.max_diff_pair ?? []).map((p) => providerMeta(p).short);
  return (
    <div className="kare-belir rounded-lg bg-sand/30 p-5" role="note">
      <p className="type-heading">{mostlyTone(tone) ? "Farkın çoğu renk tonu" : "Fark yalnız renk tonu değil"}</p>
      <p className="mt-1 text-[0.9375rem]">
        {a} ile {b} arasındaki {percent(tone.raw)} fark, iki karonun renk tonu eşitlenince {percent(tone.equalized)} oluyor.{" "}
        {mostlyTone(tone)
          ? "Yani iki kaynak büyük ölçüde aynı şeyi, başka renkte gösteriyor. Puan bu ayrımı yapmaz."
          : "Renk dışında da görünür bir ayrılık var; ne olduğunu karolardan siz okuyun."}
      </p>
    </div>
  );
}

function Signal({ label, score, measured, sample }: { label: string; score: number; measured: string | null; sample: string | false | null }) {
  return (
    <div>
      <h3 className="type-heading flex items-end justify-between gap-3">
        {label}
        <span className={cn("type-figure text-3xl", isUnusual(score) && "text-mark")}>{formatScore(score)}</span>
      </h3>
      <ScoreRuler score={score} className="mt-3" />
      <p className="mt-3 max-w-prose text-sm text-muted">
        {isUnusual(score) ? "Çizginin üstünde." : "Çizginin altında."} {measured} {sample}
      </p>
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
