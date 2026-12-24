import { RecordTag } from '@/shared/ui';

/** Marks the fastest of all the user's solves wherever it is shown. */
export function PersonalBestBadge() {
  return (
    <RecordTag>
      <abbr title="Personal best">PB</abbr>
    </RecordTag>
  );
}
