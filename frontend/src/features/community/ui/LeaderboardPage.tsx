import { ph, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import { formatTime } from '@/features/solving';
import { countOf } from '@/shared/lib/countOf';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, MatPage, TextLink } from '@/shared/ui';

import { type Board, leaderboardQuery, ownPlaceQuery } from '../api/leaderboardApi';
import { ordinal } from '../lib/ordinal';
import { useBoard } from '../model/useBoard';
import { BoardChoice } from './BoardChoice';
import styles from './LeaderboardPage.module.css';
import { Places } from './Places';

/** Who is the fastest, and who has the most stars, of all with a public profile. */
export function LeaderboardPage() {
  usePageTitle(t`Leaderboards`);
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const [current, setBoard] = useBoard();
  const own = useQuery({ ...ownPlaceQuery(current.board), enabled: signedIn });
  // After the user's own place, which their latest solves can have changed.
  const ranked = useQuery({
    ...leaderboardQuery(current.board),
    enabled: !signedIn || !own.isPending,
  });
  const { hasFailed, isRetrying, retry } = loadFailure(signedIn ? [own, ranked] : [ranked]);

  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The leaderboard did not load`}
        text={t`Check your connection, then load it again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load it again</Trans>
          </Button>
        }
      />
    );
  }

  return (
    <div data-ground="sheet" className={styles.sheet}>
      <div className={styles.head}>
        <h1 className={styles.title}>
          <Trans>Leaderboards</Trans>
        </h1>
        <BoardChoice current={current.board} onChoose={setBoard} />
      </div>
      <p className={styles.own}>
        {signedIn ? (
          own.data && <OwnPlace own={own.data} board={current.board} missing={current.missing} />
        ) : (
          <>
            <Trans>
              Do you want a place here? <TextLink to="/register">Create an account</TextLink> and
              make your profile public.
            </Trans>
          </>
        )}
      </p>
      {ranked.data?.length === 0 ? (
        <p className={styles.empty}>
          <Trans>Nobody has a place here yet.</Trans>
        </p>
      ) : (
        <Places
          board={current.board}
          people={ranked.data}
          loadingLabel={t`Loading the leaderboard`}
          className={styles.places}
        />
      )}
      <p className={styles.note}>
        <Trans>
          Everyone with a public profile is ranked, by what they have saved themselves. Nobody
          checks the times, but those under 2.50 seconds do not count. The places are renewed every
          hour.
        </Trans>
      </p>
    </div>
  );
}

interface OwnPlaceProps {
  own: { is_visible: boolean; place: number | null; value: number | null };
  board: Board;
  missing: string;
}

function OwnPlace({ own, board, missing }: OwnPlaceProps) {
  const decimals = useTimeDecimals();
  if (!own.is_visible) {
    return (
      <>
        <Trans>
          You are not ranked, because others do not see your profile. You can change that on your{' '}
          <TextLink to="/account">account page</TextLink>.
        </Trans>
      </>
    );
  }
  if (own.place === null || own.value === null) return missing;
  const value = board === 'STARS' ? countOf(own.value, 'star') : formatTime(own.value, decimals);
  return (
    <>
      <Trans>
        You are <strong>{ph({ place: ordinal(own.place) })}</strong> with {value}.
      </Trans>
    </>
  );
}
