import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

/** `connect` and `confirmed`: the server knows which Google account it is, for ten minutes. */
type GoogleReturn = 'connect' | 'confirmed' | 'failed' | 'cancelled';

/**
 * What has come of a visit to Google, on the page to which it led back. It leaves the
 * address, so that a reload does not tell it again.
 */
export function useGoogleReturn(): GoogleReturn | null {
  const [params, setParams] = useSearchParams();
  const inAddress = params.get('google') as GoogleReturn | null;
  const [outcome] = useState(inAddress);

  useEffect(() => {
    if (inAddress === null) return;
    setParams(
      (current) => {
        const kept = new URLSearchParams(current);
        kept.delete('google');
        return kept;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [inAddress, setParams]);

  return outcome;
}
