import { Badge, Card } from '@/components/ui/card';
import { formatTime, statusOf } from '@/lib/format';
import { checkLabel, reasonLabel } from '@/lib/review';

import styles from './review.module.css';

type Review = {
  id: string;
  decision: string;
  message: string | null;
  reasons: string[];
  checks: string[];
  private_note: string | null;
  created_at: string;
};

/** Every answer the team gave, newest first. */
export function History({ reviews }: { reviews: Review[] }) {
  return (
    <Card>
      <h2>History</h2>
      {reviews.length === 0 ? (
        <p className={`muted ${styles.line}`}>No answers sent yet.</p>
      ) : (
        <ol className={styles.history}>
          {reviews.map((review) => {
            const { label, tone } = statusOf(review.decision);
            return (
              <li key={review.id}>
                <p className={styles.when}>
                  <Badge tone={tone}>{review.decision === 'needs_more' ? 'Asked for more' : label}</Badge>
                  <span className="muted">{formatTime(review.created_at)}</span>
                </p>
                {review.message && <p>“{review.message}”</p>}
                {review.reasons.length > 0 && <p className="muted">Why: {review.reasons.map(reasonLabel).join(', ')}</p>}
                {review.checks.length > 0 && <p className="muted">Matched: {review.checks.map(checkLabel).join(', ')}</p>}
                {review.private_note && <p className="muted">Team note: {review.private_note}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
