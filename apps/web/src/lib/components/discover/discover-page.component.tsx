'use client';

import type { DietaryTag } from '@shareplate/common';
import { BellPlus, Compass, LocateFixed } from 'lucide-react';
import dynamic from 'next/dynamic';
import * as React from 'react';
import { ChipToggleGroup } from '@/lib/components/common/chip-toggle-group.component';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ViewToggle } from '@/lib/components/common/view-toggle.component';
import { DIETARY_TAG_OPTIONS } from '@/lib/constants/listings.constants';
import { useDiscoverListings, type DiscoverParams } from '@/lib/services/listings/use-discover-listings.service';
import { useGetMyProfile } from '@/lib/services/profile/use-get-my-profile.service';
import { useGetReferenceData } from '@/lib/services/reference-data/use-get-reference-data.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button } from '@/lib/ui/button.ui';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';
import { Select } from '@/lib/ui/select.ui';
import { fromDateTimeLocalValue } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { ListingSummaryCard } from './listing-summary-card.component';
import { SearchAlertsDialog } from './search-alerts-dialog.component';

// Leaflet touches `window`, so the map only loads in the browser
const ListingMap = dynamic(() => import('./listing-map.component'), {
  ssr: false,
  loading: () => <LoadingSkeleton rows={4} />,
});

type LocationSource = 'device' | 'profile' | 'area';
interface SearchLocation {
  lat: number;
  lng: number;
  source: LocationSource;
  label: string;
}

/**
 * `/discover`: available food in list and map views, sorted by distance or expiry, with
 * filters for category, dietary tags, allergens, quantity, distance and pickup time
 * (FR-22, FR-23). Location comes from the device, the saved address, or a chosen area when
 * permission is denied (Sec 4.2). Recipients can save the search as an alert (FR-28).
 */
export function DiscoverPage() {
  const locale = useUiStore((s) => s.locale);
  const isRecipient = useSessionStore((s) => s.user?.role === 'recipient');
  const reference = useGetReferenceData();
  const profile = useGetMyProfile();

  const [mode, setMode] = React.useState<'list' | 'map'>('list');
  const [location, setLocation] = React.useState<SearchLocation | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [geoMessage, setGeoMessage] = React.useState<string | null>(null);
  const [areaId, setAreaId] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [dietaryTags, setDietaryTags] = React.useState<DietaryTag[]>([]);
  const [excludeAllergens, setExcludeAllergens] = React.useState<string[]>([]);
  const [minQuantity, setMinQuantity] = React.useState('');
  const [radiusKm, setRadiusKm] = React.useState(10);
  const [pickupBefore, setPickupBefore] = React.useState('');
  const [sortBy, setSortBy] = React.useState<'distance' | 'expires_at'>('distance');
  const [alertsOpen, setAlertsOpen] = React.useState(false);

  // Start from the saved address when there is one
  const savedLat = profile.data?.privateDetails.lat;
  const savedLng = profile.data?.privateDetails.lng;
  React.useEffect(() => {
    if (!location && savedLat != null && savedLng != null) {
      setLocation({ lat: savedLat, lng: savedLng, source: 'profile', label: 'your saved address' });
    }
  }, [location, savedLat, savedLng]);

  const locateDevice = () => {
    if (!('geolocation' in navigator)) {
      setGeoMessage('Location is not available on this device. Choose your area instead.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          source: 'device',
          label: 'your current location',
        });
        setAreaId('');
        setLocating(false);
      },
      () => {
        setGeoMessage('Location permission was denied. Choose your area to search nearby.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  const chooseArea = (id: string) => {
    setAreaId(id);
    const area = reference.data?.areas.find((a) => a.id === id);
    if (area) {
      setLocation({ lat: area.lat, lng: area.lng, source: 'area', label: localizedName(area, locale) });
    }
  };

  const params: DiscoverParams = {
    lat: location?.lat,
    lng: location?.lng,
    radiusKm,
    categoryId: categoryId || undefined,
    dietaryTags,
    excludeAllergens,
    minQuantity: minQuantity ? Number(minQuantity) : undefined,
    pickupBefore: pickupBefore ? fromDateTimeLocalValue(pickupBefore) : undefined,
    sortBy,
  };
  const results = useDiscoverListings(params);

  const criteriaSummary = [
    categoryId && reference.data
      ? localizedName(reference.data.categories.find((c) => c.id === categoryId) ?? { nameEn: '', nameBn: '' }, locale)
      : 'Any category',
    dietaryTags.length ? dietaryTags.join(', ') : null,
    minQuantity ? `at least ${minQuantity}` : null,
    location ? `within ${radiusKm} km of ${location.label}` : 'anywhere',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discover surplus food"
        subtitle="Food shared by donors near you. Exact addresses are shared once a donor accepts your claim."
        actions={
          isRecipient ? (
            <Button variant="outline" onClick={() => setAlertsOpen(true)}>
              <BellPlus className="h-4 w-4" aria-hidden="true" />
              Save search alert
            </Button>
          ) : undefined
        }
      />

      <section aria-label="Search location and filters" className="space-y-4 rounded-xl border border-stone-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="discover-area">Search near</Label>
            <Select id="discover-area" value={areaId} onChange={(e) => chooseArea(e.target.value)}>
              <option value="">{location && location.source !== 'area' ? `Using ${location.label}` : 'Choose an area'}</option>
              {reference.data?.areas.map((area) => (
                <option key={area.id} value={area.id}>
                  {localizedName(area, locale)}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="outline" disabled={locating} onClick={locateDevice}>
            <LocateFixed className="h-4 w-4" aria-hidden="true" />
            {locating ? 'Locating...' : 'Use my location'}
          </Button>
        </div>
        <FormAlert variant="info" message={geoMessage} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="discover-category">Category</Label>
            <Select id="discover-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Any category</option>
              {reference.data?.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {localizedName(c, locale)}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discover-radius">Distance: within {radiusKm} km</Label>
            <input
              id="discover-radius"
              type="range"
              min={1}
              max={25}
              step={1}
              value={radiusKm}
              disabled={!location}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="h-10 w-full accent-emerald-600 disabled:opacity-50"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discover-min-quantity">Minimum quantity</Label>
            <Input
              id="discover-min-quantity"
              type="number"
              inputMode="decimal"
              min={0}
              value={minQuantity}
              onChange={(e) => setMinQuantity(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="discover-pickup-before">Pickup starts before</Label>
            <Input
              id="discover-pickup-before"
              type="datetime-local"
              value={pickupBefore}
              onChange={(e) => setPickupBefore(e.target.value)}
            />
          </div>
        </div>

        <ChipToggleGroup
          id="discover-dietary"
          label="Dietary"
          options={DIETARY_TAG_OPTIONS.map((o) => ({ value: o.value, label: locale === 'bn' ? o.labelBn : o.labelEn }))}
          value={dietaryTags}
          onChange={(value) => setDietaryTags(value as DietaryTag[])}
        />
        {reference.data && (
          <ChipToggleGroup
            id="discover-allergens"
            label="Exclude allergens"
            options={reference.data.allergenTags.map((a) => ({ value: a.id, label: localizedName(a, locale) }))}
            value={excludeAllergens}
            onChange={setExcludeAllergens}
          />
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ViewToggle mode={mode} onChange={setMode} />
        <div className="flex items-center gap-2">
          <Label htmlFor="discover-sort" className="text-sm text-stone-600">
            Sort
          </Label>
          <Select
            id="discover-sort"
            value={location ? sortBy : 'expires_at'}
            onChange={(e) => setSortBy(e.target.value as 'distance' | 'expires_at')}
            className="w-auto"
          >
            <option value="distance" disabled={!location}>
              Nearest first
            </option>
            <option value="expires_at">Expiring soonest</option>
          </Select>
        </div>
      </div>

      {results.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : results.isError || !results.data ? (
        <ErrorState
          message={extractFormErrorMessage(results.error, 'Could not load available food')}
          onRetry={() => void results.refetch()}
        />
      ) : mode === 'map' ? (
        <ListingMap listings={results.data.items} center={location ?? undefined} radiusKm={location ? radiusKm : undefined} />
      ) : results.data.items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No food matches right now"
          description="Try a wider distance or fewer filters, or save this search to be notified when matching food is posted."
        />
      ) : (
        <>
          <p className="text-sm text-stone-600" role="status">
            {results.data.meta.totalItems} listing{results.data.meta.totalItems === 1 ? '' : 's'} available
          </p>
          <ul aria-label="Available listings" className="space-y-3">
            {results.data.items.map((listing) => (
              <ListingSummaryCard key={listing.id} listing={listing} />
            ))}
          </ul>
        </>
      )}

      {isRecipient && (
        <SearchAlertsDialog
          open={alertsOpen}
          onOpenChange={setAlertsOpen}
          criteriaSummary={criteriaSummary}
          criteria={{
            categoryIds: categoryId ? [categoryId] : [],
            dietaryTags,
            minQuantity: minQuantity ? Number(minQuantity) : undefined,
            maxDistanceKm: radiusKm,
            lat: location?.lat,
            lng: location?.lng,
          }}
        />
      )}
    </div>
  );
}
