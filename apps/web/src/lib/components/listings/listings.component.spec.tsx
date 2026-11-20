import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChipToggleGroup } from '@/lib/components/common/chip-toggle-group.component';
import { createQueryClient } from '@/lib/config/query-client.config';
import type { ReferenceData } from '@/lib/types/listings.types';
import { toDateTimeLocalValue } from '@/lib/utils/date.utils';
import { ListingLocationStep } from './listing-location-step.component';
import { ListingPhotoUploader } from './listing-photo-uploader.component';
import { ListingTimingStep } from './listing-timing-step.component';

const AREA_ID = '33333333-3333-4333-8333-333333333333';

const referenceData: ReferenceData = {
  categories: [{ id: 'cat-1', slug: 'cooked-meals', nameEn: 'Cooked Meals', nameBn: 'রান্না করা খাবার', icon: null }],
  allergenTags: [{ id: 'alg-1', slug: 'nuts', nameEn: 'Contains Nuts', nameBn: 'বাদাম রয়েছে' }],
  units: [{ id: 'unit-1', code: 'portions', nameEn: 'Portions', nameBn: 'প্লেট' }],
  areas: [
    { id: AREA_ID, slug: 'dhanmondi', city: 'Dhaka', nameEn: 'Dhanmondi', nameBn: 'ধানমন্ডি', lat: 23.7461, lng: 90.3742 },
  ],
};

function withQueryClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Spec 04 Frontend Listing Tests', () => {
  describe('Safety & Timing step (FR-15, NFR-22)', () => {
    it('blocks continuing until the food safety confirmation is checked', async () => {
      const onSubmit = vi.fn();
      render(<ListingTimingStep onBack={vi.fn()} onSubmit={onSubmit} />);

      expect(screen.getByText('Food safety guidelines')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Continue to Pickup' }));

      expect(
        await screen.findByText('Please confirm the food is safe and fresh before publishing (NFR-22)'),
      ).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      fireEvent.click(screen.getByLabelText(/I confirm this food is safe/));
      fireEvent.click(screen.getByRole('button', { name: 'Continue to Pickup' }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      const values = onSubmit.mock.calls[0]![0];
      expect(values.safetyConfirmed).toBe(true);
      expect(values.expiresAt).toMatch(/Z$/);
    });

    it('shows an inline error when the pickup window ends after expiry', async () => {
      const onSubmit = vi.fn();
      render(<ListingTimingStep onBack={vi.fn()} onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText('Pickup window end'), {
        target: { value: toDateTimeLocalValue(inHours(6)) },
      });
      fireEvent.click(screen.getByLabelText(/I confirm this food is safe/));
      fireEvent.click(screen.getByRole('button', { name: 'Continue to Pickup' }));

      expect(
        await screen.findByText('Pickup window must end on or before food expiry time'),
      ).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('never pre-checks the safety confirmation, even when editing', () => {
      render(
        <ListingTimingStep
          defaultValues={{ preparedAt: inHours(-1).toISOString(), expiresAt: inHours(4).toISOString() }}
          onBack={vi.fn()}
          onSubmit={vi.fn()}
        />,
      );
      expect(screen.getByLabelText(/I confirm this food is safe/)).not.toBeChecked();
    });
  });

  describe('Tag chips (FR-16)', () => {
    it('toggles selection with aria-pressed', () => {
      const onChange = vi.fn();
      render(
        <ChipToggleGroup
          id="dietary"
          label="Dietary tags"
          options={[
            { value: 'halal', label: 'Halal' },
            { value: 'vegan', label: 'Vegan' },
          ]}
          value={['halal']}
          onChange={onChange}
        />,
      );
      expect(screen.getByRole('button', { name: /Halal/ })).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'Vegan' }));
      expect(onChange).toHaveBeenCalledWith(['halal', 'vegan']);
      fireEvent.click(screen.getByRole('button', { name: /Halal/ }));
      expect(onChange).toHaveBeenCalledWith([]);
    });
  });

  describe('Pickup location step (FR-17, Sec 4.2)', () => {
    function renderLocation(onSubmit = vi.fn()) {
      render(
        <ListingLocationStep
          referenceData={referenceData}
          submitLabel="Publish Listing"
          isSubmitting={false}
          errorMsg={null}
          onBack={vi.fn()}
          onSubmit={onSubmit}
        />,
      );
      return onSubmit;
    }

    it('shows the privacy notice and pins to the area centre when no location is given', async () => {
      const onSubmit = renderLocation();
      expect(screen.getByText(/Exact address is hidden until you accept a claim/)).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Area'), { target: { value: AREA_ID } });
      expect(await screen.findByText('Pin set to the centre of Dhanmondi')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Exact pickup address'), {
        target: { value: 'House 12, Road 5, Dhanmondi' },
      });
      fireEvent.change(screen.getByLabelText('Contact phone for pickup'), {
        target: { value: '+8801711000000' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Publish Listing' }));

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0]![0]).toMatchObject({ areaId: AREA_ID, lat: 23.7461, lng: 90.3742 });
    });

    it('falls back to the manual address when location permission is denied', async () => {
      vi.stubGlobal('navigator', {
        ...navigator,
        geolocation: {
          getCurrentPosition: (_ok: unknown, fail: (err: unknown) => void) => fail({ code: 1 }),
        },
      });
      renderLocation();

      fireEvent.click(screen.getByRole('button', { name: 'Use my current location' }));
      expect(await screen.findByText(/Location permission was denied/)).toBeInTheDocument();
    });
  });

  describe('Photo uploader (FR-14)', () => {
    it('shows uploaded photos and removes them', () => {
      const onChange = vi.fn();
      const urls = ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg'];
      withQueryClient(<ListingPhotoUploader value={urls} onChange={onChange} />);

      expect(screen.getAllByRole('img')).toHaveLength(2);
      fireEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }));
      expect(onChange).toHaveBeenCalledWith(['https://cdn.example/b.jpg']);
    });

    it('uploads only as many photos as fit within the limit of 5', async () => {
      const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
        const files = (init.body as FormData).getAll('files');
        return new Response(
          JSON.stringify({ photos: files.map((_, i) => ({ url: `https://cdn.example/new-${i}.jpg`, path: `p${i}` })) }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      });
      vi.stubGlobal('fetch', fetchMock);
      const onChange = vi.fn();
      const existing = ['1', '2', '3', '4'].map((n) => `https://cdn.example/${n}.jpg`);
      withQueryClient(<ListingPhotoUploader value={existing} onChange={onChange} />);

      const files = ['x.jpg', 'y.jpg'].map((name) => new File(['img'], name, { type: 'image/jpeg' }));
      fireEvent.change(document.getElementById('listing-photos-gallery')!, { target: { files } });

      await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
      expect((fetchMock.mock.calls[0]![1].body as FormData).getAll('files')).toHaveLength(1);
      expect(onChange.mock.calls[0]![0]).toHaveLength(5);
      expect(screen.getByText(/Only 5 photos are allowed/)).toBeInTheDocument();
    });
  });
});
