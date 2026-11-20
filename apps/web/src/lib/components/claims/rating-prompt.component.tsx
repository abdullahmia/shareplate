'use client';

import { Star } from 'lucide-react';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { useCreateRating } from '@/lib/services/claims/use-claim-actions.service';
import type { HandoverDetails } from '@/lib/types/claims.types';
import { Button } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

const SCORE_LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

function Stars({ score }: { score: number }) {
  return (
    <span aria-label={`${score} out of 5 stars`} className="inline-flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn('h-4 w-4', n <= score ? 'fill-amber-400 text-amber-400' : 'text-slate-300')}
        />
      ))}
    </span>
  );
}

/**
 * After a closed handover, each party rates the other from 1 to 5 with an optional comment
 * (FR-43). One rating per party per handover (Sec 6.2).
 */
export function RatingPrompt({
  claimId,
  counterpartyName,
  rating,
}: {
  claimId: string;
  counterpartyName: string;
  rating: HandoverDetails['rating'];
}) {
  const create = useCreateRating();
  const [score, setScore] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  if (rating.viewerRating) {
    return (
      <section aria-label="Your rating" className="space-y-1 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-700">
        <p className="flex flex-wrap items-center gap-2">
          You rated {counterpartyName} <Stars score={rating.viewerRating.score} />
        </p>
        {rating.viewerRating.comment && <p className="italic">“{rating.viewerRating.comment}”</p>}
      </section>
    );
  }
  if (!rating.canRate) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (score === 0) {
      setErrorMsg('Choose from 1 to 5 stars');
      return;
    }
    setErrorMsg(null);
    try {
      await create.mutateAsync({ id: claimId, body: { score, comment: comment.trim() || undefined } });
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not save your rating'));
    }
  };

  return (
    <section aria-labelledby="rating-title" className="space-y-3 rounded-xl border border-amber-200 bg-white p-5">
      <h2 id="rating-title" className="text-base font-semibold text-slate-900">
        Rate {counterpartyName}
      </h2>
      <form method="post" onSubmit={(e) => void submit(e)} noValidate aria-label={`Rate ${counterpartyName}`} className="space-y-3">
        <div role="radiogroup" aria-label="Rating" className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={score === n}
              aria-label={`${n} star${n === 1 ? '' : 's'}: ${SCORE_LABELS[n - 1]}`}
              onClick={() => setScore(n)}
              className="rounded p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Star
                aria-hidden="true"
                className={cn('h-7 w-7', n <= score ? 'fill-amber-400 text-amber-400' : 'text-slate-300')}
              />
            </button>
          ))}
          {score > 0 && <span className="ml-2 text-sm text-slate-600">{SCORE_LABELS[score - 1]}</span>}
        </div>
        <FormTextareaField
          id="rating-comment"
          label="Comment (optional)"
          rows={2}
          maxLength={500}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <FormAlert variant="error" message={errorMsg} />
        <div className="flex justify-end">
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? 'Saving...' : 'Submit Rating'}
          </Button>
        </div>
      </form>
    </section>
  );
}
