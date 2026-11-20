import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type AuthenticatedUser, type ClaimStatus, ERROR_CODES } from '@shareplate/common';
import type { CreateRatingInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

interface RatingRow {
  id: string;
  claim_id: string;
  rater_id: string;
  rated_user_id: string;
  score: number;
  comment: string | null;
  created_at: string | Date;
}

/**
 * Ratings between the two parties of a closed handover (FR-43, Sec 6.2): one per party per
 * handover, always for the counterparty. Profile aggregates (FR-47) arrive with Spec 08.
 */
@Injectable()
export class RatingsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createRating(user: AuthenticatedUser, claimId: string, input: CreateRatingInput) {
    const claim = await this.databaseService.query<{
      status: ClaimStatus;
      recipient_id: string;
      donor_id: string;
    }>(
      `SELECT c.status, c.recipient_id, l.donor_id
       FROM public.claims c
       JOIN public.listings l ON l.id = c.listing_id
       WHERE c.id = $1`,
      [claimId],
    );
    const row = claim.rows[0];
    if (!row) {
      throw new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'Claim not found' });
    }

    const ratedUserId =
      row.recipient_id === user.id ? row.donor_id : row.donor_id === user.id ? row.recipient_id : null;
    if (!ratedUserId) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Only the donor and recipient of this handover can rate it',
      });
    }
    if (row.status !== 'closed') {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'You can rate a handover once it is complete',
      });
    }

    try {
      const inserted = await this.databaseService.query<RatingRow>(
        `INSERT INTO public.ratings (claim_id, rater_id, rated_user_id, score, comment)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, claim_id, rater_id, rated_user_id, score, comment, created_at`,
        [claimId, user.id, ratedUserId, input.score, input.comment || null],
      );
      const rating = inserted.rows[0]!;
      return {
        id: rating.id,
        claimId: rating.claim_id,
        raterId: rating.rater_id,
        ratedUserId: rating.rated_user_id,
        score: rating.score,
        comment: rating.comment,
        createdAt: rating.created_at,
      };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException({
          errorCode: ERROR_CODES.CONFLICT,
          message: 'You have already rated this handover',
        });
      }
      throw error;
    }
  }
}
