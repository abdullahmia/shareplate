'use client';

import 'leaflet/dist/leaflet.css';
import Link from 'next/link';
import * as React from 'react';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { ROUTES } from '@/lib/constants/routes.constants';
import type { ListingSummary } from '@/lib/types/listings.types';

const DHAKA_CENTER: [number, number] = [23.7808, 90.4093];

function FitToPoints({ points }: { points: [number, number][] }) {
  const map = useMap();
  React.useEffect(() => {
    if (points.length === 1) map.setView(points[0]!, 14);
    else if (points.length > 1) map.fitBounds(points, { padding: [32, 32], maxZoom: 15 });
  }, [map, points]);
  return null;
}

export interface ListingMapProps {
  listings: ListingSummary[];
  center?: { lat: number; lng: number };
  radiusKm?: number;
}

/**
 * Map view of available listings (FR-22). Each listing is drawn as an approximate area, never
 * a pin on the exact address, which stays private until a claim is accepted (FR-17).
 */
export default function ListingMap({ listings, center, radiusKm }: ListingMapProps) {
  const points = React.useMemo<[number, number][]>(
    () => [
      ...listings.map((l) => [l.approxLocation.lat, l.approxLocation.lng] as [number, number]),
      ...(center ? [[center.lat, center.lng] as [number, number]] : []),
    ],
    [listings, center],
  );

  return (
    <div className="h-[28rem] overflow-hidden rounded-xl border border-stone-200" aria-label="Map of available food">
      <MapContainer center={center ? [center.lat, center.lng] : DHAKA_CENTER} zoom={12} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToPoints points={points} />
        {center && radiusKm && (
          <Circle
            center={[center.lat, center.lng]}
            radius={radiusKm * 1000}
            pathOptions={{ color: '#0f766e', weight: 1, fillOpacity: 0.04 }}
          />
        )}
        {center && (
          <CircleMarker
            center={[center.lat, center.lng]}
            radius={6}
            pathOptions={{ color: '#1d4ed8', fillColor: '#3b82f6', fillOpacity: 1 }}
          >
            <Popup>Your search location</Popup>
          </CircleMarker>
        )}
        {listings.map((listing) => (
          <CircleMarker
            key={listing.id}
            center={[listing.approxLocation.lat, listing.approxLocation.lng]}
            radius={12}
            pathOptions={{ color: '#047857', fillColor: '#10b981', fillOpacity: 0.55 }}
          >
            <Popup>
              <div className="space-y-1">
                <p className="font-medium">{listing.title}</p>
                <p>
                  {listing.remainingQuantity} {listing.unit.nameEn} · approx. area
                </p>
                <Link href={ROUTES.LISTING_DETAIL(listing.id)} className="font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
                  View & claim
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
