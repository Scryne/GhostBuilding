// Geçmiş yılların uydu karosu (Esri Wayback). En yakın ölçek her yılda ve her yerde yoktur; olmayan
// karonun yerine bir üst ölçeğin ilgili parçası büyütülür. Böylece güncel görüntü eski yıl sanılmaz.
import { addProtocol } from "maplibre-gl";

const ROOT = "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery";
const SIZE = 256;
/** Bu ölçeğe kadar bütün dünya her sürümde vardır. */
const ALWAYS = 13;

export const YEAR_TILES = (release: string) => `yil://${release}/{z}/{y}/{x}`;

export interface TilePart {
  z: number;
  x: number;
  y: number;
  /** Üst karonun içinden alınacak kare. */
  crop: { x: number; y: number; size: number };
}

/** `up` kademe üstteki karo ve onun içinde aranan karoya düşen parça. */
export function parentPart(z: number, x: number, y: number, up: number): TilePart {
  const n = 2 ** up;
  const size = SIZE / n;
  return { z: z - up, x: Math.floor(x / n), y: Math.floor(y / n), crop: { x: (x % n) * size, y: (y % n) * size, size } };
}

const BLOCK = 8;
interface TileMap {
  data: number[];
  select: number[];
}
const blocks = new Map<string, Promise<TileMap | null>>();

/** Karo o sürümde var mı? Sorular 8×8'lik öbeklerle sorulur ve oturum boyunca saklanır. */
async function sourceOf(release: string, { z, x, y }: TilePart): Promise<string | null> {
  if (z <= ALWAYS) return release;
  const [left, top] = [x - (x % BLOCK), y - (y % BLOCK)];
  const key = `${release}/${z}/${top}/${left}/${BLOCK}/${BLOCK}`;
  let block = blocks.get(key);
  if (!block) {
    block = fetch(`${ROOT}/MapServer/tilemap/${key}`)
      .then((r) => (r.ok ? (r.json() as Promise<TileMap>) : null))
      .catch(() => null);
    blocks.set(key, block);
    // Bağlantı kesintisi kalıcı "yok" sayılmaz.
    void block.then((answer) => answer ?? blocks.delete(key));
  }
  const answer = await block;
  if (!answer?.data) return null;
  const at = answer.data.length === 1 ? 0 : (y - top) * BLOCK + (x - left);
  // "select" görüntünün gerçekten durduğu sürümdür; doğrudan istenince yönlendirme beklenmez.
  return answer.data[at] === 1 ? String(answer.select?.[at] ?? release) : null;
}

async function load(url: string, signal: AbortSignal): Promise<ArrayBuffer | ImageBitmap> {
  const [release, z, y, x] = url.slice("yil://".length).split("/");
  for (let up = 0; up <= Number(z); up++) {
    const part = parentPart(Number(z), Number(x), Number(y), up);
    const source = await sourceOf(release, part);
    signal.throwIfAborted();
    if (!source) continue;
    const response = await fetch(`${ROOT}/WMTS/1.0.0/default028mm/MapServer/tile/${source}/${part.z}/${part.y}/${part.x}`, { signal });
    if (!response.ok) continue;
    if (up === 0) return response.arrayBuffer();
    const { x: left, y: top, size } = part.crop;
    return createImageBitmap(await response.blob(), left, top, size, size, { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: "high" });
  }
  // Hiçbir ölçekte yoksa koyu kare: altta duran güncel görüntü o yılın sanılmasın.
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#0a1a24";
  context.fillRect(0, 0, 1, 1);
  return createImageBitmap(canvas);
}

export const registerYearTiles = () => addProtocol("yil", async ({ url }, { signal }) => ({ data: await load(url, signal) }));
