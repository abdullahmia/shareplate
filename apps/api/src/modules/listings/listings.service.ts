import { Injectable } from '@nestjs/common';
import { type AuthenticatedUser, computeApproxLocation } from '@shareplate/common';
import type { CreateListingInput, DiscoverListingsQuery } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class ListingsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createListing(user: AuthenticatedUser, input: CreateListingInput) {
    const approxLocation = computeApproxLocation(input.lat, input.lng);
    return {
      donorId: user.id,
      title: input.title,
      categoryId: input.categoryId,
      quantity: input.quantity,
      remainingQuantity: input.quantity,
      unitId: input.unitId,
      dietaryTags: input.dietaryTags,
      allergenTags: input.allergenTags,
      storageNotes: input.storageNotes,
      preparedAt: input.preparedAt,
      expiresAt: input.expiresAt,
      pickupWindowStart: input.pickupWindowStart,
      pickupWindowEnd: input.pickupWindowEnd,
      approxLocation,
      status: 'listed',
      createdAt: new Date().toISOString(),
    };
  }

  async discoverListings(query: DiscoverListingsQuery) {
    return {
      items: [],
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems: 0,
        totalPages: 0,
      },
    };
  }
}
