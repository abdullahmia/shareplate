import { MapPin, Navigation, Phone } from 'lucide-react';
import * as React from 'react';
import type { HandoverDetails } from '@/lib/types/claims.types';

/** Google Maps directions to the exact pickup pin, which opens the maps app on phones. */
export function directionsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/**
 * The exact pickup point, unlocked for the matched Recipient once the claim is accepted
 * (FR-35): address, instructions, a call button and directions.
 */
export function PickupLocationCard({
  pickup,
  donorName,
}: {
  pickup: NonNullable<HandoverDetails['pickup']>;
  donorName: string;
}) {
  return (
    <section aria-labelledby="pickup-location-title" className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
      <h2 id="pickup-location-title" className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" />
        Pickup location
      </h2>
      <p className="text-sm font-medium text-slate-900">{pickup.exactAddress}</p>
      {pickup.pickupInstructions && (
        <p className="text-sm text-slate-700">
          <span className="font-medium">Instructions: </span>
          {pickup.pickupInstructions}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <a
          href={`tel:${pickup.contactPhone.replace(/[\s-]/g, '')}`}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          Call {donorName} ({pickup.contactPhone})
        </a>
        <a
          href={directionsUrl(pickup.lat, pickup.lng)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          Open in Maps
        </a>
      </div>
    </section>
  );
}
