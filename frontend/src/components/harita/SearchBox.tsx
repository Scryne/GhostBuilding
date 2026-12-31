"use client";

import { useRef, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { getApiError, placesApi } from "@/lib/api";
import { parseCoords } from "@/lib/format";
import type { PlaceResult } from "@/lib/types";
import { useMapState } from "./state";

/** Yer araması. Nominatim politikası otomatik tamamlamaya izin vermez: yalnız gönderince aranır. */
export function SearchBox() {
  const { flyTo, ready } = useMapState();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<PlaceResult[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const open = message !== null || (hits !== null && hits.length > 0);

  const close = () => {
    setHits(null);
    setMessage(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    close();
    if (q.length < 2) {
      setMessage("En az iki harf yazın ya da “enlem, boylam” girin.");
      return;
    }
    const coords = parseCoords(q);
    if (coords) {
      flyTo(coords.lat, coords.lng, 15);
      return;
    }
    const turn = ++latest.current;
    setBusy(true);
    try {
      const places = await placesApi.search(q);
      if (turn !== latest.current) return;
      setHits(places);
      if (places.length === 0) setMessage(`“${q}” bulunamadı. Başka bir yazım ya da “enlem, boylam” deneyin.`);
    } catch (error) {
      if (turn === latest.current) setMessage(`${getApiError(error)} Koordinatla arama yine çalışır.`);
    } finally {
      if (turn === latest.current) setBusy(false);
    }
  };

  return (
    <form
      role="search"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          close();
          input.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
      className="relative"
    >
      <label htmlFor="yer" className="sr-only">
        Yer adı ya da koordinat
      </label>
      <div className="flex overflow-hidden rounded-lg bg-surface shadow-float focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-sea">
        <input
          ref={input}
          id="yer"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Yer adı ya da 48.3055, -4.5140"
          className="min-h-[3.25rem] min-w-0 flex-1 bg-transparent pl-4 text-base outline-none lg:text-[0.9375rem] placeholder:text-muted"
        />
        <button
          type="submit"
          disabled={!ready || busy}
          aria-label={busy ? "Aranıyor" : "Ara"}
          className="press flex min-w-12 items-center justify-center hover:bg-tint disabled:opacity-55"
        >
          <Search className="size-5" aria-hidden />
        </button>
      </div>
      <div role="status" className="sr-only">
        {busy ? "Aranıyor" : hits?.length ? `${hits.length} sonuç` : ""}
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-popover mt-2 max-h-80 min-w-72 overflow-y-auto overscroll-contain rounded-lg bg-surface p-2 shadow-float">
          {message && (
            <p role="alert" className="p-3 text-sm">
              {message}
            </p>
          )}
          <ul>
            {hits?.map((hit) => (
              <li key={`${hit.lat},${hit.lng}`}>
                <button
                  type="button"
                  onClick={() => {
                    flyTo(hit.lat, hit.lng, 14);
                    close();
                  }}
                  className="min-h-11 w-full rounded-sm px-3 py-2 text-left text-sm hover:bg-tint"
                >
                  {hit.display_name}
                </button>
              </li>
            ))}
          </ul>
          <p className="px-3 py-2 text-xs text-muted">Arama: © OpenStreetMap katkıcıları, Nominatim</p>
        </div>
      )}
    </form>
  );
}
