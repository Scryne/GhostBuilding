// Uydu karoları: güncel görüntü (Esri World Imagery) ve geçmiş yıllar (Esri Wayback). En yakın ölçek her yılda ve her yerde yoktur; olmayan
// karonun yerine bir üst ölçeğin ilgili parçası büyütülür. Böylece güncel görüntü eski yıl sanılmaz.
import { addProtocol } from "maplibre-gl";

const ROOT = "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery";
const SIZE = 256;
/** Bu ölçeğe kadar bütün dünya her sürümde vardır. */
const ALWAYS = 13;

const NOW = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer";

export const NOW_TILES = "uydu://{z}/{y}/{x}";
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
  select?: number[];
}
const blocks = new Map<string, Promise<TileMap | null>>();

const blockKey = (root: string, { z, x, y }: TilePart) => `${root}/${z}/${y - (y % BLOCK)}/${x - (x % BLOCK)}/${BLOCK}/${BLOCK}`;

/** Karo var mı? Sorular 8×8'lik öbeklerle sorulur ve oturum boyunca saklanır. Yanıt alınamazsa null. */
async function lookUp(root: string, part: TilePart): Promise<{ there: boolean; select?: number } | null> {
  const key = blockKey(root, part);
  let block = blocks.get(key);
  if (!block) {
    block = fetch(key)
      .then((r) => (r.ok ? (r.json() as Promise<TileMap>) : null))
      .catch(() => null);
    blocks.set(key, block);
    // Bağlantı kesintisi kalıcı "yok" sayılmaz.
    void block.then((answer) => answer ?? blocks.delete(key));
  }
  const answer = await block;
  if (!answer?.data) return null;
  const at = answer.data.length === 1 ? 0 : (part.y % BLOCK) * BLOCK + (part.x % BLOCK);
  return { there: answer.data[at] === 1, select: answer.select?.[at] };
}

/** Karonun o yıl için durduğu sürüm. "select" doğrudan istenince yönlendirme beklenmez. */
async function sourceOf(release: string, part: TilePart): Promise<string | null> {
  if (part.z <= ALWAYS) return release;
  const answer = await lookUp(`${ROOT}/MapServer/tilemap/${release}`, part);
  return answer?.there ? String(answer.select ?? release) : null;
}

async function pictureOf(response: Response, { crop }: TilePart, up: number): Promise<ArrayBuffer | ImageBitmap> {
  if (up === 0) return response.arrayBuffer();
  return createImageBitmap(await response.blob(), crop.x, crop.y, crop.size, crop.size, { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: "high" });
}

/**
 * Güncel karo. Esri "bu ölçekte görüntü yok" yanıtını CORS başlığı olmadan gönderir; tarayıcıda bağlantı
 * hatasından ayrılmaz. Karo gelmeyince listeye sorulur: yoksa üst ölçeğe çıkılır, liste de yanıt vermiyorsa kesintidir.
 */
export async function loadNow(url: string, signal: AbortSignal): Promise<ArrayBuffer | ImageBitmap> {
  const [z, y, x] = url.slice("uydu://".length).split("/").map(Number);
  for (let up = 0; up <= z; up++) {
    const part = parentPart(z, x, y, up);
    const list = `${NOW}/tilemap`;
    // Öbek daha önce sorulduysa yok olduğu bilinen karo hiç istenmez.
    if (blocks.has(blockKey(list, part)) && (await lookUp(list, part))?.there === false) continue;
    const response = await fetch(`${NOW}/tile/${part.z}/${part.y}/${part.x}?blankTile=false`, { signal }).catch(() => null);
    signal.throwIfAborted();
    if (response?.ok) return pictureOf(response, part, up);
    if ((await lookUp(list, part))?.there !== false) throw new Error("Uydu karosu alınamadı");
  }
  throw new Error("Uydu karosu yok");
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
    return pictureOf(response, part, up);
  }
  // Hiçbir ölçekte yoksa koyu kare: altta duran güncel görüntü o yılın sanılmasın.
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#0a1a24";
  context.fillRect(0, 0, 1, 1);
  return createImageBitmap(canvas);
}

export function registerTiles() {
  addProtocol("uydu", async ({ url }, { signal }) => ({ data: await loadNow(url, signal) }));
  addProtocol("yil", async ({ url }, { signal }) => ({ data: await load(url, signal) }));
}
