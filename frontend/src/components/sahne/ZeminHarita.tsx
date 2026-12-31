"use client";

// Sahnenin zemini: yerin gerçek haritası, istifle aynı kamerada. Etkileşimsizdir; kamerayı Sahne sürer.
import { useEffect, useRef } from "react";
import { Map as MapLibre, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { mapStyle } from "@/components/harita/altlik";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

export default function ZeminHarita({ onMap }: { onMap: (map: MapLibre | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    const element = box.current;
    let map: MapLibre;
    try {
      map = new MapLibre({
        container: element,
        style: mapStyle(false, window.location.origin),
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
      });
    } catch {
      return; // WebGL yok: hazır kabartma zemin olarak kalır.
    }
    map.on("error", () => undefined); // Vektör kaynağı düşerse zemin sade kalır, sahne çalışır.
    map.once("idle", () => {
      element.style.opacity = "1";
    });
    onMap(map);
    return () => {
      onMap(null);
      map.remove();
    };
  }, [onMap]);
  return <div ref={box} aria-hidden className="!absolute inset-0 transition-opacity duration-500" style={{ opacity: 0 }} />;
}
