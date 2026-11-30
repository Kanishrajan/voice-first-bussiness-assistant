import { useEffect, useMemo, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { StatusNotice } from '../ui/BrutalistUI';

export interface MapLocationPin {
  id: string;
  kind: 'business' | 'supplier';
  title: string;
  subtitle?: string;
  latitude: number;
  longitude: number;
}

interface MapboxLocationsMapProps {
  accessToken: string;
  pins: MapLocationPin[];
  focusedPinId?: string | null;
  onSelectPin?: (pin: MapLocationPin) => void;
}

export function MapboxLocationsMap({
  accessToken,
  pins,
  focusedPinId,
  onSelectPin,
}: MapboxLocationsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map());
  const [mapError, setMapError] = useState<string | null>(null);

  const validPins = useMemo(
    () =>
      pins.filter(
        (p) =>
          Number.isFinite(p.latitude) &&
          Number.isFinite(p.longitude) &&
          Math.abs(p.latitude) <= 90 &&
          Math.abs(p.longitude) <= 180,
      ),
    [pins],
  );

  useEffect(() => {
    if (!accessToken || !containerRef.current) return;

    if (!mapboxgl.supported()) {
      setMapError('WebGL is unavailable in this browser; showing the coordinate directory instead.');
      return;
    }

    setMapError(null);
    mapboxgl.accessToken = accessToken;

    const initialCenter: [number, number] =
      validPins.length > 0
        ? [validPins[0].longitude, validPins[0].latitude]
        : [78.1198, 9.9177];

    let map: mapboxgl.Map;
    try {
      map = new mapboxgl.Map({
        container: containerRef.current,
        style: 'mapbox://styles/mapbox/light-v11',
        center: initialCenter,
        zoom: validPins.length > 0 ? 8 : 6,
      });
    } catch (err) {
      setMapError(err instanceof Error ? err.message : 'Unable to initialize Mapbox GL map.');
      return;
    }

    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    map.on('error', (e) => {
      if (e?.error?.message) {
        setMapError(`Mapbox error: ${e.error.message}`);
      }
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [accessToken]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current.clear();

    if (validPins.length === 0) return;

    const bounds = new mapboxgl.LngLatBounds();

    for (const pin of validPins) {
      const el = document.createElement('button');
      el.type = 'button';
      el.title = pin.title;
      el.className =
        pin.kind === 'business'
          ? 'w-5 h-5 bg-[#252A52] border-2 border-[#171717] shadow-[2px_2px_0_#171717] cursor-pointer'
          : 'w-4 h-4 bg-[#B65C3B] border-2 border-[#171717] shadow-[2px_2px_0_#171717] cursor-pointer';

      const popupEl = document.createElement('div');
      popupEl.className = 'text-xs text-[#171717] space-y-0.5';
      const badge = document.createElement('p');
      badge.className = 'font-mono text-[10px] font-bold uppercase text-[#252A52]';
      badge.textContent = pin.kind === 'business' ? 'Workshop' : 'Supplier';
      const titleEl = document.createElement('p');
      titleEl.className = 'font-bold';
      titleEl.textContent = pin.title;
      popupEl.appendChild(badge);
      popupEl.appendChild(titleEl);
      if (pin.subtitle) {
        const subEl = document.createElement('p');
        subEl.className = 'text-[#4A4A45]';
        subEl.textContent = pin.subtitle;
        popupEl.appendChild(subEl);
      }

      const popup = new mapboxgl.Popup({ offset: 14, closeButton: true }).setDOMContent(popupEl);

      el.addEventListener('click', () => {
        onSelectPin?.(pin);
      });

      const marker = new mapboxgl.Marker({ element: el })
        .setLngLat([pin.longitude, pin.latitude])
        .setPopup(popup)
        .addTo(map);

      markersRef.current.set(pin.id, marker);
      bounds.extend([pin.longitude, pin.latitude]);
    }

    if (validPins.length === 1) {
      map.flyTo({ center: [validPins[0].longitude, validPins[0].latitude], zoom: 12, duration: 500 });
    } else {
      map.fitBounds(bounds, { padding: 56, maxZoom: 12, duration: 500 });
    }
  }, [validPins, onSelectPin]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedPinId) return;
    const pin = validPins.find((p) => p.id === focusedPinId);
    if (!pin) return;

    map.flyTo({ center: [pin.longitude, pin.latitude], zoom: 12.5, duration: 600 });
    const marker = markersRef.current.get(pin.id);
    if (marker && !marker.getPopup()?.isOpen()) {
      marker.togglePopup();
    }
  }, [focusedPinId, validPins]);

  if (!accessToken) {
    return (
      <StatusNotice
        tone="info"
        title="Mapbox access token not configured."
        message="Add a public Mapbox token (MAPBOX_ACCESS_TOKEN or NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN) to display the interactive Mapbox supply-chain map. Coordinate directory and OpenStreetMap links remain available below."
      />
    );
  }

  if (mapError) {
    return (
      <StatusNotice
        tone="warning"
        title="Mapbox Display Notice"
        message={mapError}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div
        ref={containerRef}
        className="w-full h-[380px] border-2 border-[#171717] bg-[#EEECE5]"
        aria-label="Interactive Mapbox map showing workshop and supplier locations"
      />
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#40403C]">
        <span className="inline-flex items-center gap-2 font-semibold">
          <span className="inline-block w-3.5 h-3.5 bg-[#252A52] border border-[#171717]" />
          Your Workshop
        </span>
        <span className="inline-flex items-center gap-2 font-semibold">
          <span className="inline-block w-3.5 h-3.5 bg-[#B65C3B] border border-[#171717]" />
          Suppliers ({validPins.filter((p) => p.kind === 'supplier').length} pinned)
        </span>
      </div>
    </div>
  );
}
