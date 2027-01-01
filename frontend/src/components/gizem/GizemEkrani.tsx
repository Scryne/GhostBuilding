"use client";

// Ana ekran: solda liste ya da açılan yerin dosyası, sağda uydu haritası. "/" ve "/yer/<ad>" aynı
// bileşeni çizer; yer açmak adresi değiştirir ama haritayı yeniden kurmaz.
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LocateFixed, Search, Shuffle } from "lucide-react";
import { KINDS, KIND_ORDER, distanceKm, filterPlaces, type Kind, type Place, type PlaceFile } from "@/lib/gizem";
import { WAYBACK_YEARS } from "@/lib/yillar";
import { formatCount } from "@/lib/format";
import { usePlaceFiles, usePlaces } from "@/hooks/useGizem";
import { Loading } from "@/components/ui/Mark";
import { cn } from "@/lib/cn";
import { PlaceFilePanel } from "./Dosya";
import { PanelHeader } from "./PanelBasligi";
import { KindIcon, PlaceRow } from "./parcalar";
import type { Point, View } from "./GizemHarita";

const GizemHarita = dynamic(() => import("./GizemHarita"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center">
      <Loading label="Harita yükleniyor" />
    </div>
  ),
});

const PAGE = 60;
const TITLE = "GhostBuilding: gizemli yerler haritası";
const slugOf = (pathname: string) => /^\/yer\/([^/]+)/.exec(pathname)?.[1] ?? null;
const TOOL = "press min-h-11 rounded-sm px-4 text-[0.9375rem] font-semibold";
const MAP_TOOL = "press pointer-events-auto min-h-11 rounded-sm bg-surface px-3.5 text-[0.9375rem] font-semibold hover:bg-tint aria-pressed:bg-ink aria-pressed:text-ground";

interface Props {
  /** Adresle doğrudan açılan yer; dosyası sunucuda yazılır. */
  first?: (Place & PlaceFile) | null;
  /** Dizin gelene kadar görünen ilk yerler. */
  listed: Place[];
  counts: Record<Kind, number>;
}

export function GizemEkrani({ first = null, listed, counts }: Props) {
  const slug = slugOf(usePathname());
  const { data: all, error: indexError } = usePlaces();
  const places = all ?? listed;
  const total = KIND_ORDER.reduce((n, k) => n + counts[k], 0);

  const [kinds, setKinds] = useState<ReadonlySet<Kind>>(new Set());
  const [query, setQuery] = useState("");
  const [near, setNear] = useState<Point | null>(null);
  const [locating, setLocating] = useState<"idle" | "busy" | "failed">("idle");
  const [view, setView] = useState<View | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [labels, setLabels] = useState(true);
  const [noMap, setNoMap] = useState(false);
  const [satellite, setSatellite] = useState(true);
  // Yıl ve eğim açık yere aittir; başka yere geçince kendiliğinden sıfırlanır.
  const [tools, setTools] = useState<{ slug: string | null; year: number; tilted: boolean }>({ slug: null, year: WAYBACK_YEARS.length, tilted: false });
  const { year, tilted } = tools.slug === slug ? tools : { year: WAYBACK_YEARS.length, tilted: false };
  const release = WAYBACK_YEARS[year]?.[1] ?? null;
  const [shownRelease, setShownRelease] = useState<string | null>(null);
  const yearName = WAYBACK_YEARS[year]?.[0] ?? "güncel";

  const selected = useMemo(
    () => (slug ? (places.find((p) => p.id === slug) ?? (first?.id === slug ? first : null)) : null),
    [slug, places, first]
  );
  const { data: files, error: filesError } = usePlaceFiles(Boolean(selected) && first?.id !== slug);
  const file = first?.id === slug ? first! : slug ? files?.[slug] : undefined;

  const matching = useMemo(() => filterPlaces(places, kinds, query), [places, kinds, query]);
  const searching = query.trim() !== "";
  const rows = useMemo(() => {
    if (near) {
      return matching
        .map((place) => ({ place, km: distanceKm(near, place) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 40)
        .map(({ place, km }) => ({ place, note: `${formatCount(Math.round(km))} km uzakta, ${KINDS[place.tur].one.toLocaleLowerCase("tr")}` }));
    }
    const shown = searching || !view || noMap ? matching : matching.filter(view);
    return shown.map((place) => ({ place, note: undefined }));
  }, [matching, near, searching, view, noMap]);

  const say = indexError
    ? "Yerlerin tamamı yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."
    : locating === "busy"
      ? "Konumunuz alınıyor…"
      : locating === "failed"
        ? "Konum alınamadı. Tarayıcıdan konum izni verip yeniden deneyin."
        : near
          ? `Size en yakın ${rows.length} yer`
          : !all
            ? `${formatCount(total)} yer yükleniyor…`
            : rows.length === 0
              ? searching
                ? "Sonuç yok. Başka bir ad ya da ülke deneyin."
                : "Bu alanda kayıtlı yer yok. Haritayı uzaklaştırın."
              : searching
                ? `${formatCount(rows.length)} sonuç`
                : noMap
                  ? `${formatCount(rows.length)} yer`
                  : `Haritada görünen ${formatCount(rows.length)} yer`;

  const open = useCallback((place: Place) => window.history.pushState(null, "", `/yer/${place.id}`), []);
  const panel = useRef<HTMLElement>(null);
  const close = useCallback(() => window.history.pushState(null, "", "/"), []);
  // Dosya kapanınca odak, açıldığı satıra (liste değiştiyse aramaya) döner.
  const before = useRef(slug);
  useEffect(() => {
    const closed = before.current;
    before.current = slug;
    if (slug || !closed) return;
    const list = panel.current;
    (list?.querySelector<HTMLElement>(`[data-yer="${closed}"]`) ?? list?.querySelector<HTMLElement>("[data-donus]"))?.focus({ preventScroll: true });
  }, [slug]);
  function onView(next: View) {
    setView(() => next);
    setLimit(PAGE);
  }

  useEffect(() => {
    document.title = selected ? `${selected.ad} · GhostBuilding` : TITLE;
  }, [selected]);
  useEffect(() => {
    if (!slug) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slug, close]);

  function toggleKind(kind: Kind) {
    const next = new Set(kinds);
    if (!next.delete(kind)) next.add(kind);
    setKinds(next);
    setLimit(PAGE);
  }
  function surprise() {
    const pool = matching.filter((p) => p.foto && p.id !== slug);
    const written = pool.filter((p) => p.baslik);
    const from = written.length > 0 && Math.random() < 0.7 ? written : pool;
    if (from.length > 0) open(from[Math.floor(Math.random() * from.length)]);
  }
  function locate() {
    if (near) {
      setNear(null);
      return;
    }
    if (!navigator.geolocation) {
      setLocating("failed");
      return;
    }
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating("idle");
        setNear({ en: coords.latitude, boy: coords.longitude });
      },
      () => setLocating("failed"),
      { timeout: 9000 }
    );
  }

  return (
    <div className="flex h-dvh flex-col-reverse overflow-hidden lg:grid lg:grid-cols-[26.25rem_1fr]">
      <main ref={panel} className={cn("relative z-[2] min-h-0 flex-none overflow-hidden bg-surface lg:h-dvh", noMap ? "h-full" : "h-[56dvh]")}>
        <div className="flex h-full flex-col" inert={Boolean(selected)}>
          <PanelHeader total={total} />
          <div id="icerik" tabIndex={-1} className="outline-none flex min-h-0 flex-1 flex-col">
            {!selected && <h1 className="sr-only">Gizemli yerler haritası</h1>}
            <div className="px-4 pb-2.5 lg:px-6 lg:pb-3.5">
              <label className="flex h-11 items-center gap-2.5 rounded-sm bg-tint px-3.5 text-muted focus-within:outline focus-within:outline-2 focus-within:outline-sea lg:h-12">
                <Search className="size-[1.125rem] shrink-0" aria-hidden />
                <span className="sr-only">Yer, ülke ya da olay ara</span>
                <input
                  type="search"
                  data-donus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE);
                  }}
                  placeholder="Yer, ülke ya da olay ara"
                  autoComplete="off"
                  enterKeyHint="search"
                  className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-muted focus-visible:outline-none"
                />
              </label>
              <div className="my-2 grid grid-cols-2 gap-2 lg:mb-3.5">
                <button type="button" onClick={surprise} className={cn(TOOL, "flex items-center justify-center gap-2 whitespace-nowrap bg-tint px-2 max-lg:text-sm hover:bg-rule")}>
                  <Shuffle className="size-[1.125rem] shrink-0" aria-hidden />
                  Rastgele bir gizem
                </button>
                <button
                  type="button"
                  onClick={locate}
                  aria-pressed={near !== null}
                  disabled={locating === "busy"}
                  className={cn(TOOL, "flex items-center justify-center gap-2 whitespace-nowrap bg-tint px-2 max-lg:text-sm hover:bg-rule aria-pressed:bg-ink aria-pressed:text-ground")}
                >
                  <LocateFixed className="size-[1.125rem] shrink-0" aria-hidden />
                  Yakınımdakiler
                </button>
              </div>
              <div role="group" aria-label="Türe göre süz" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
                {KIND_ORDER.map((kind) => {
                  const on = kinds.has(kind);
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleKind(kind)}
                      className={cn(
                        "press flex min-h-10 flex-none items-center gap-1.5 rounded-full px-3 text-sm lg:min-h-9",
                        on ? "bg-ink font-semibold text-ground" : "bg-tint hover:bg-rule"
                      )}
                    >
                      {on ? <span className="size-2 rounded-full ring-1 ring-ground/50" style={{ background: KINDS[kind].color }} aria-hidden /> : <KindIcon kind={kind} className="size-4" />}
                      {KINDS[kind].label}
                      <span className={cn("nums", on ? "text-ground/75" : "text-muted")}>{counts[kind]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p role={searching || near || locating !== "idle" ? "status" : undefined} className="border-t border-rule px-4 py-2 text-sm text-muted lg:px-6 lg:py-2.5">
              {say}
            </p>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-6 lg:px-4">
              <ul>
                {rows.slice(0, limit).map(({ place, note }) => (
                  <li key={place.id}>
                    <PlaceRow place={place} note={note} onOpen={open} />
                  </li>
                ))}
              </ul>
              {rows.length > limit && (
                <button type="button" onClick={() => setLimit(limit + PAGE)} className={cn(TOOL, "mx-2 mt-3 w-[calc(100%-1rem)] bg-tint hover:bg-rule")}>
                  Daha fazla göster
                </button>
              )}
            </div>
          </div>
        </div>
        {selected && <PlaceFilePanel place={selected} file={file} failed={Boolean(filesError)} places={all ?? []} onOpen={open} onClose={close} />}
      </main>

      <section aria-label="Uydu haritası" className={cn("relative min-h-0 flex-1 bg-[#04070a] lg:h-dvh", noMap && "max-lg:hidden")}>
        {noMap ? (
          <p className="absolute inset-0 m-auto h-fit max-w-sm px-6 text-center text-muted">
            Bu tarayıcı haritayı çizemiyor (WebGL kapalı). Yerlerin listesi ve dosyaları solda açık.
          </p>
        ) : (
          <>
            <GizemHarita
              places={matching}
              selected={selected}
              near={near}
              release={release}
              tilted={tilted}
              labels={labels}
              onOpen={open}
              onView={onView}
              onYear={setShownRelease}
              onFail={() => setNoMap(true)}
              onSatellite={setSatellite}
            />
            <div role="status" className="pointer-events-none absolute left-4 right-16 top-4 z-[3] flex justify-center">
              {!satellite && (
                <p className="rounded-sm bg-surface px-4 py-2.5 text-[0.9375rem]">Uydu görüntüsü şu an gelmiyor. Yerler ve dosyaları çalışıyor; bağlantınızı kontrol edin.</p>
              )}
            </div>
            <div className="pointer-events-none absolute inset-x-2 bottom-2 z-[3] flex flex-wrap items-end gap-2 pr-9 lg:inset-x-4 lg:bottom-9 lg:pr-0">
              {selected && (
                <div className="pointer-events-auto max-w-xl flex-[1_1_16rem] rounded-md bg-surface px-4 pb-0.5 pt-2 text-[0.9375rem]">
                  <div className="flex justify-between gap-4">
                    <label htmlFor="uydu-yili">Uydu görüntüsü</label>
                    <b className="nums">{release && release !== shownRelease ? `${yearName} yükleniyor…` : yearName}</b>
                  </div>
                  <input
                    id="uydu-yili"
                    type="range"
                    min={0}
                    max={WAYBACK_YEARS.length}
                    value={year}
                    aria-valuetext={yearName}
                    onChange={(e) => setTools({ slug, year: Number(e.target.value), tilted })}
                    className="range h-9"
                  />
                </div>
              )}
              <div className="ml-auto flex gap-2">
                <button type="button" aria-pressed={tilted} onClick={() => setTools({ slug, year, tilted: !tilted })} className={MAP_TOOL}>
                  Yandan bak
                </button>
                <button type="button" aria-pressed={labels} onClick={() => setLabels(!labels)} className={MAP_TOOL}>
                  Yer adları
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
