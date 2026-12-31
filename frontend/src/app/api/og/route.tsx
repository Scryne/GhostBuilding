import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { CATEGORIES, INK, MARK } from "@/lib/domain";
import { formatCoords, formatScore } from "@/lib/format";
import { BASELINE_P99_SCORE } from "@/lib/score";

const SIZE = { width: 1200, height: 630 };
const PAPER = "#E9ECEE";

const Logo = ({ size }: { size: number }) => (
  <div style={{ display: "flex", position: "relative", width: size, height: size }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: size * 0.66, height: size * 0.66, background: INK }} />
    <div
      style={{
        position: "absolute",
        right: 0,
        bottom: 0,
        width: size * 0.66,
        height: size * 0.66,
        border: `${Math.round(size * 0.07)}px solid ${MARK}`,
      }}
    />
  </div>
);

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
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 72, padding: 80, background: PAPER, color: INK }}>
          <Logo size={300} />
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
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: PAPER, color: INK }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 60, fontWeight: 700, letterSpacing: "-0.02em", color: category.hex }}>{category.label}</div>
            <div style={{ fontSize: 34, marginTop: 14 }}>{lat !== null && lng !== null ? formatCoords(lat, lng) : ""}</div>
          </div>
          <Logo size={84} />
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <div style={{ fontSize: 170, fontWeight: 700, lineHeight: 0.9, letterSpacing: "-0.04em" }}>{formatScore(score)}</div>
            <div style={{ fontSize: 34, marginLeft: 20 }}>/ 100 anomali puanı</div>
          </div>
          <div style={{ display: "flex", position: "relative", width: bar, height: 34, marginTop: 40, borderBottom: `3px solid ${INK}` }}>
            <div style={{ position: "absolute", left: 0, top: 0, width: (bar * BASELINE_P99_SCORE) / 100, height: 31, background: "#C6CDD2" }} />
            <div
              style={{
                position: "absolute",
                left: (bar * BASELINE_P99_SCORE) / 100,
                top: 0,
                width: (bar * Math.max(0, score - BASELINE_P99_SCORE)) / 100,
                height: 31,
                background: MARK,
              }}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, marginTop: 14 }}>
            <span>{`Sıradan yerlerin %99'u ${BASELINE_P99_SCORE}'nin altında`}</span>
            <span style={{ fontWeight: 700 }}>GhostBuilding</span>
          </div>
        </div>
      </div>
    ),
    SIZE
  );
}
