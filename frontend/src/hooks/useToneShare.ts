"use client";

import useSWR from "swr";
import { resolveMediaUrl } from "@/lib/site";
import type { Pixels, ToneShare } from "@/lib/ton";
import { measuredTone } from "@/lib/yerler";
import type { AnomalyDetail } from "@/lib/types";

async function bitmap(src: string): Promise<ImageBitmap> {
  // Sayfadaki <img> aynı adresi CORS başlığı olmadan önbelleğe almış olabilir; tuval onu okuyamaz.
  const res = await fetch(src, { cache: "no-store" });
  if (!res.ok) throw new Error(`Karo okunamadı: ${res.status}`);
  return createImageBitmap(await res.blob(), { colorSpaceConversion: "none" });
}

function pixels(image: ImageBitmap, side: number): Pixels {
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, side, side);
  return context.getImageData(0, 0, side, side);
}

/** Motor gibi: iki karo, küçüğünün kenarına indirilip karşılaştırılır (MapTiler 512, diğerleri 256 piksel). */
async function measure(a: string, b: string, recorded: number): Promise<ToneShare | null> {
  const [x, y] = await Promise.all([bitmap(a), bitmap(b)]);
  const side = Math.min(x.width, y.width);
  // Hesap yavaş telefonda yarım saniye sürer; ayrı iş parçacığında koşar ki sahne takılmasın.
  const worker = new Worker(new URL("../lib/ton.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<ToneShare | null>) => resolve(e.data);
      worker.onerror = () => reject(new Error("Ton hesabı koşmadı"));
      worker.postMessage([pixels(x, side), pixels(y, side), recorded]);
    });
  } finally {
    worker.terminate();
  }
}

/**
 * En farklı çiftin farkında renk tonunun payı; kanıt karolarından tarayıcıda hesaplanır. Karo
 * okunamazsa ya da hesap kayıttaki ölçümü vermezse referans ölçümüne bakılır; o da yoksa null kalır ve ekranda bir şey söylenmez.
 */
export function useToneShare(detail: AnomalyDetail, ready: boolean): ToneShare | null {
  const recorded = detail.meta_data?.score_breakdown?.raw_max_diff;
  const [a, b] = (detail.meta_data?.max_diff_pair ?? []).map((p) =>
    resolveMediaUrl(detail.images.find((i) => i.provider.toLowerCase() === p.toLowerCase())?.image_url ?? "")
  );
  const { data } = useSWR(
    ready && a && b && recorded != null ? ["ton", a, b, recorded] : null,
    () => measure(a!, b!, recorded!),
    { revalidateOnFocus: false, revalidateOnReconnect: false, shouldRetryOnError: false }
  );
  if (!ready) return null;
  if (data) return data;
  const known = recorded == null ? null : measuredTone(detail.lat, detail.lng, recorded);
  return known == null ? null : { raw: recorded!, equalized: known };
}
