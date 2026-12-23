import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { AttractionItem, Coordinates, HotelOption, ItineraryDay } from '../types/travel';

interface DestinationMapProps {
  center: Coordinates;
  destination: string;
  attractions: AttractionItem[];
  hotels: HotelOption[];
  selectedHotelId?: string;
  activeDay?: ItineraryDay | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidCoord(c?: Coordinates): c is Coordinates {
  return Boolean(
    c &&
      typeof c.lat === 'number' &&
      typeof c.lng === 'number' &&
      Number.isFinite(c.lat) &&
      Number.isFinite(c.lng) &&
      Math.abs(c.lat) <= 90 &&
      Math.abs(c.lng) <= 180,
  );
}

export function DestinationMap({
  center,
  destination,
  attractions,
  hotels,
  selectedHotelId,
  activeDay,
}: DestinationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = isValidCoord(center)
      ? [center.lat, center.lng]
      : [35.0116, 135.7681];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 12,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 18,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerGroupRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const boundsPoints: Array<[number, number]> = [];

    if (isValidCoord(center)) {
      boundsPoints.push([center.lat, center.lng]);
    }

    // Plot active day itinerary stops and connecting route polyline
    const dayPoints: Array<[number, number]> = [];
    if (activeDay) {
      activeDay.activities.forEach((act, idx) => {
        if (!isValidCoord(act.coordinates)) return;
        const pt: [number, number] = [act.coordinates.lat, act.coordinates.lng];
        dayPoints.push(pt);
        boundsPoints.push(pt);

        const markerIcon = L.divIcon({
          className: 'tripmate-pin',
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0B63E5;color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 8px rgba(11,99,229,0.35);">${idx + 1}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        L.marker(pt, { icon: markerIcon })
          .bindPopup(
            `<div style="min-width:160px;font-family:DM Sans,sans-serif;">
              <div style="font-size:11px;color:#0B63E5;font-weight:600;margin-bottom:2px;">Stop ${idx + 1} · ${escapeHtml(act.time)}</div>
              <div style="font-size:13px;font-weight:700;color:#0F172A;">${escapeHtml(act.title)}</div>
              <div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(act.location)}</div>
            </div>`,
          )
          .addTo(layer);
      });

      if (dayPoints.length > 1) {
        L.polyline(dayPoints, {
          color: '#0B63E5',
          weight: 2.5,
          opacity: 0.72,
          dashArray: '6 6',
        }).addTo(layer);
      }
    } else {
      // Plot top attractions
      attractions.forEach((attr) => {
        if (!isValidCoord(attr.coordinates)) return;
        const pt: [number, number] = [attr.coordinates.lat, attr.coordinates.lng];
        boundsPoints.push(pt);

        const markerIcon = L.divIcon({
          className: 'tripmate-pin',
          html: `<div style="width:14px;height:14px;border-radius:9999px;background:#0B63E5;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.28);"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        });

        L.marker(pt, { icon: markerIcon })
          .bindPopup(
            `<div style="min-width:160px;font-family:DM Sans,sans-serif;">
              <div style="font-size:11px;color:#0B63E5;font-weight:600;">${escapeHtml(attr.category)}</div>
              <div style="font-size:13px;font-weight:700;color:#0F172A;">${escapeHtml(attr.name)}</div>
              <div style="font-size:12px;color:#475569;margin-top:2px;">Best: ${escapeHtml(attr.bestTime)}</div>
            </div>`,
          )
          .addTo(layer);
      });
    }

    // Plot selected hotel pin
    const selectedHotel = hotels.find((h) => h.id === selectedHotelId);
    if (selectedHotel && isValidCoord(selectedHotel.coordinates)) {
      const pt: [number, number] = [selectedHotel.coordinates.lat, selectedHotel.coordinates.lng];
      boundsPoints.push(pt);

      const hotelIcon = L.divIcon({
        className: 'tripmate-hotel-pin',
        html: `<div style="width:26px;height:26px;border-radius:8px;background:#0F172A;color:#fff;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 8px rgba(15,23,42,0.35);">H</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      L.marker(pt, { icon: hotelIcon })
        .bindPopup(
          `<div style="min-width:160px;font-family:DM Sans,sans-serif;">
            <div style="font-size:11px;color:#475569;font-weight:600;">Selected Stay</div>
            <div style="font-size:13px;font-weight:700;color:#0F172A;">${escapeHtml(selectedHotel.name)}</div>
            <div style="font-size:12px;color:#475569;">${escapeHtml(selectedHotel.neighborhood)} · $${selectedHotel.pricePerNight}/night</div>
          </div>`,
        )
        .addTo(layer);
    }

    if (boundsPoints.length >= 2) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (isValidCoord(center)) {
      map.setView([center.lat, center.lng], 12);
    }
  }, [center, destination, attractions, hotels, selectedHotelId, activeDay]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-200 bg-sky-50">
      <div ref={containerRef} className="h-full w-full min-h-[320px]" aria-label={`Interactive map of ${destination}`} />
    </div>
  );
}
