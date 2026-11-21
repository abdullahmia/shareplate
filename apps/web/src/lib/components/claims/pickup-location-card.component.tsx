import { MapPin, Navigation, Phone } from 'lucide-react';
import * as React from 'react';
import type { HandoverDetails } from '@/lib/types/claims.types';
import { buttonClassName } from '@/lib/ui/button.ui';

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
    <section aria-labelledby="pickup-location-title" className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
      <h2 id="pickup-location-title" className="flex items-center gap-2 text-base font-medium text-stone-900">
        <MapPin strokeWidth={1.5} className="h-4 w-4 text-stone-500" aria-hidden="true" />
        Pickup location
      </h2>
      <p className="text-sm font-medium text-stone-900">{pickup.exactAddress}</p>
      {pickup.pickupInstructions && (
        <p className="text-sm text-stone-700">
          <span className="font-medium">Instructions: </span>
          {pickup.pickupInstructions}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <a
          href={`tel:${pickup.contactPhone.replace(/[\s-]/g, '')}`}
          className={buttonClassName({ variant: 'outline' })}
        >
          <Phone className="h-4 w-4" aria-hidden="true" />
          Call {donorName} ({pickup.contactPhone})
        </a>
        <a
          href={directionsUrl(pickup.lat, pickup.lng)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClassName()}
        >
          <Navigation className="h-4 w-4" aria-hidden="true" />
          Open in Maps
        </a>
      </div>
    </section>
  );
}
