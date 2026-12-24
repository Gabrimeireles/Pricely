import { useRef } from 'react';
import { MapPinIcon } from 'lucide-react';

import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';

import { useMountEffect } from '@/hooks/use-mount-effect';

export type StoreMapEstablishment = {
  id: string;
  brandName: string;
  unitName: string;
  neighborhood: string;
  distanceKm?: number | null;
  latitude?: number | null;
  longitude?: number | null;
};

type Props = {
  height?: number;
  center: { lat: number; lng: number } | null;
  radiusKm: number;
  establishments: StoreMapEstablishment[];
};

declare global {
  interface Window {
    L: typeof Leaflet;
  }
}

export function storePopup(store: StoreMapEstablishment, distLabel: string) {
  const root = document.createElement('div');
  root.style.cssText = 'font-family:sans-serif;min-width:140px';
  const line = (text: string, css: string) => {
    const el = document.createElement('div');
    el.style.cssText = css;
    el.textContent = text;
    root.append(el);
  };
  line(store.brandName, 'font-weight:700;font-size:13px');
  line(store.unitName, 'color:#666;font-size:12px');
  line(`📍 ${distLabel}`, 'color:#888;font-size:11px;margin-top:2px');
  return root;
}

export function StoreMap({ height = 360, center, radiusKm, establishments }: Props) {
  if (establishments.length === 0 && !center) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-muted text-muted-foreground"
      >
        <MapPinIcon className="size-8 opacity-40" />
        <p className="text-[13.5px]">Adicione sua localização para ver as lojas no mapa</p>
      </div>
    );
  }

  // Leaflet é imperativo: qualquer mudança de entrada recria o mapa, então a key remonta o canvas.
  const mapKey = [
    center?.lat,
    center?.lng,
    radiusKm,
    ...establishments.map((e) => `${e.id}:${e.latitude},${e.longitude}`),
  ].join('|');
  return <LeafletCanvas key={mapKey} height={height} center={center} radiusKm={radiusKm} establishments={establishments} />;
}

function LeafletCanvas({ height = 360, center, radiusKm, establishments }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useMountEffect(() => {
    let cancelled = false;
    let mounted: Leaflet.Map | null = null;

    import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;

      const storesWithCoords = establishments.filter(
        (s): s is StoreMapEstablishment & { latitude: number; longitude: number } =>
          typeof s.latitude === 'number' && typeof s.longitude === 'number',
      );

      // Compute zoom so the radius circle occupies ~50% of the container height,
      // leaving context around it. At latitude 23° (Brazil):
      //   visible_km ≈ containerHeight * 40075 * cos(23°) / (256 * 2^Z)
      const zoomForRadius = (km: number, containerHeight: number) => {
        const visibleFactor = (containerHeight * 40075 * 0.917 * 0.5) / 256;
        return Math.min(18, Math.max(5, Math.floor(Math.log2(visibleFactor / (2 * km)))));
      };

      // Center on user location; fall back to store centroid if no GPS
      const storeCentroid: [number, number] | null = storesWithCoords.length > 0
        ? [
            storesWithCoords.reduce((s, e) => s + e.latitude, 0) / storesWithCoords.length,
            storesWithCoords.reduce((s, e) => s + e.longitude, 0) / storesWithCoords.length,
          ]
        : null;

      const initialCenter: [number, number] = center
        ? [center.lat, center.lng]
        : storeCentroid ?? [-15.77972, -47.92972]; // Brasília as geographic center of Brazil

      // Use logical OR so clientHeight=0 (before first paint) falls back to the prop
      const containerHeight = containerRef.current?.clientHeight || height;
      const initialZoom = center ? zoomForRadius(radiusKm, containerHeight) : storeCentroid ? 12 : 5;

      const map = L.map(containerRef.current, {
        center: initialCenter,
        zoom: initialZoom,
        zoomControl: true,
        attributionControl: true,
      });

      // Handle dialog/animation cases where container size isn't final at mount
      mounted = map;
      setTimeout(() => { if (!cancelled) map.invalidateSize(); }, 80);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      // User location marker + radius circle
      if (center) {
        const userIcon = L.divIcon({
          html: `<div style="
            width:16px;height:16px;border-radius:50%;
            background:var(--color-primary,#1d6f5e);
            border:3px solid white;
            box-shadow:0 0 0 3px rgba(29,111,94,0.3);
          "></div>`,
          className: '',
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
        L.marker([center.lat, center.lng], { icon: userIcon })
          .addTo(map)
          .bindPopup('Sua localização');

        L.circle([center.lat, center.lng], {
          radius: radiusKm * 1000,
          color: 'var(--color-primary,#1d6f5e)',
          fillColor: 'var(--color-primary,#1d6f5e)',
          fillOpacity: 0.06,
          weight: 2,
        }).addTo(map);
      }

      // Store markers
      storesWithCoords.forEach((store) => {
        const storeIcon = L.divIcon({
          html: `<div style="
            width:28px;height:28px;border-radius:50%;
            background:white;
            border:2px solid var(--color-primary,#1d6f5e);
            display:flex;align-items:center;justify-content:center;
            box-shadow:0 2px 6px rgba(0,0,0,0.15);
            font-size:14px;
          ">🏪</div>`,
          className: '',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const distLabel = store.distanceKm != null ? `${store.distanceKm.toFixed(1)} km` : store.neighborhood;
        L.marker([store.latitude, store.longitude], { icon: storeIcon })
          .addTo(map)
          .bindPopup(storePopup(store, distLabel));
      });

      // When no user location: fit bounds to visible stores
      if (!center && storesWithCoords.length > 1) {
        const points: [number, number][] = storesWithCoords.map((s) => [s.latitude, s.longitude]);
        map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 13 });
      }
    });

    return () => {
      cancelled = true;
      mounted?.remove();
    };
  });

  return (
    <div
      ref={containerRef}
      style={{ height }}
      // isolate: os z-index internos do Leaflet (400-1000) não passam por cima da barra inferior
      className="isolate overflow-hidden rounded-2xl border border-border [&_.leaflet-container]:rounded-2xl"
    />
  );
}
