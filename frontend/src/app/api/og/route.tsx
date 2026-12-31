import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { CATEGORIES, INK, MARK_BRIGHT } from "@/lib/domain";
import { formatCoords, formatScore } from "@/lib/format";
import { BASELINE_P99_SCORE } from "@/lib/score";

const SIZE = { width: 1200, height: 630 };
const GROUND = "#DCEBE7";
const SEA = "#0F6F83";
const SAND = "#E9B54A";

/** Arası `gap` kadar açılmış istif: logoda sabit, bulguda puan kadar. */
const Stack = ({ width, gap }: { width: number; gap: number }) => {
  const h = width * 0.5;
  return (
    <svg width={width} height={h + gap * 2} viewBox={`0 0 ${width} ${h + gap * 2}`}>
      {[SEA, SAND, MARK_BRIGHT].map((fill, i) => {
        const y = gap * (2 - i);
        return <path key={fill} d={`M${width / 2} ${y} L${width} ${y + h / 2} L${width / 2} ${y + h} L0 ${y + h / 2} Z`} fill={fill} />;
      })}
    </svg>
  );
};

/** Sayı parametresi: yoksa ya da bozuksa null (Number(null) sıfır verir, uydurma sayı olur). */
function numberParam(raw: string | null, min: number, max: number): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const category = Object.entries(CATEGORIES).find(([key]) => key === q.get("category"))?.[1];
  const score = numberParam(q.get("score"), 0, 100);
  const lat = numberParam(q.get("lat"), -90, 90);
  const lng = numberParam(q.get("lng"), -180, 180);

  if (!q.get("id") || !category || score === null) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 72, padding: 80, background: GROUND, color: INK }}>
          <Stack width={320} gap={70} />
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: "-0.03em" }}>GhostBuilding</div>
            <div style={{ fontSize: 36, marginTop: 20, lineHeight: 1.3 }}>Uydu kaynaklarının aynı yer için anlaşamadığı noktalar.</div>
          </div>
        </div>
      ),
      SIZE
    );
  }

  const bar = 1040;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: GROUND, color: INK }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 60, fontWeight: 700, letterSpacing: "-0.02em" }}>{category.label}</div>
            <div style={{ fontSize: 34, marginTop: 14 }}>{lat !== null && lng !== null ? formatCoords(lat, lng) : ""}</div>
          </div>
          <Stack width={260} gap={20 + score} />
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <div style={{ fontSize: 170, fontWeight: 700, lineHeight: 0.9, letterSpacing: "-0.04em" }}>{formatScore(score)}</div>
            <div style={{ fontSize: 34, marginLeft: 20 }}>/ 100 sıra dışılık puanı</div>
          </div>
          <div style={{ display: "flex", position: "relative", width: bar, height: 34, marginTop: 40, borderBottom: `3px solid ${INK}` }}>
            <div style={{ position: "absolute", left: 0, top: 0, width: (bar * BASELINE_P99_SCORE) / 100, height: 31, background: SEA }} />
            <div
              style={{
                position: "absolute",
                left: (bar * BASELINE_P99_SCORE) / 100,
                top: 0,
                width: (bar * Math.max(0, score - BASELINE_P99_SCORE)) / 100,
                height: 31,
                background: MARK_BRIGHT,
              }}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, marginTop: 14 }}>
            <span>{`60 sıradan yerin 58'i ${BASELINE_P99_SCORE} çizgisinin altında. Olasılık değildir.`}</span>
            <span style={{ fontWeight: 700 }}>GhostBuilding</span>
          </div>
        </div>
      </div>
    ),
    SIZE
  );
}
