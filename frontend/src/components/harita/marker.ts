import { CATEGORIES, CATEGORY_ORDER, INK } from "@/lib/domain";
import { AnomalyCategory } from "@/lib/types";

const SIZE = 22;
const RATIO = 2;
export const markerId = (category: string) => `bulgu-${category}`;
export const CLUSTER_IMAGE = "bulgu-kume";

function canvas(size: number, draw: (c: CanvasRenderingContext2D) => void): ImageData {
  const el = document.createElement("canvas");
  el.width = el.height = size * RATIO;
  const c = el.getContext("2d")!;
  c.scale(RATIO, RATIO);
  draw(c);
  return c.getImageData(0, 0, el.width, el.height);
}

/** Kategori işareti: beyaz karo, içinde CategoryGlyph ile aynı biçim. */
function drawCategory(category: AnomalyCategory): ImageData {
  const color = CATEGORIES[category].hex;
  return canvas(SIZE, (c) => {
    c.fillStyle = INK;
    c.fillRect(0, 0, SIZE, SIZE);
    c.fillStyle = "#fff";
    c.fillRect(1, 1, SIZE - 2, SIZE - 2);
    c.translate(3, 3);
    c.fillStyle = c.strokeStyle = color;
    c.lineWidth = 1.75;
    if (category === AnomalyCategory.CENSORED_AREA) {
      c.strokeRect(1.75, 1.75, 12.5, 12.5);
      c.fillRect(4, 4, 4, 4);
      c.fillRect(8, 8, 4, 4);
    } else if (category === AnomalyCategory.IMAGE_DISCREPANCY) {
      c.fillRect(1, 1, 9, 9);
      c.strokeRect(6.75, 6.75, 7.5, 7.5);
    } else if (category === AnomalyCategory.GHOST_BUILDING) {
      c.setLineDash([3, 2]);
      c.strokeRect(2, 2, 12, 12);
    } else {
      c.strokeRect(1.75, 1.75, 12.5, 12.5);
      c.beginPath();
      c.moveTo(2, 14);
      c.lineTo(14, 2);
      c.lineTo(14, 14);
      c.fill();
    }
  });
}

const drawCluster = () =>
  canvas(30, (c) => {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 30, 30);
    c.fillStyle = INK;
    c.fillRect(1.5, 1.5, 27, 27);
  });

/** Stil değişince MapLibre resimleri atar; eksik resim istendiğinde yeniden çizilir. */
export function drawMissing(id: string): ImageData | null {
  if (id === CLUSTER_IMAGE) return drawCluster();
  const category = CATEGORY_ORDER.find((c) => markerId(c) === id);
  return category ? drawCategory(category) : null;
}
export const MARKER_RATIO = RATIO;
