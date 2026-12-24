import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

/** Router state that opens the timer with a scramble, such as today's. */
export interface TimerLocationState {
  scramble?: string;
}

/**
 * The scramble that the link to this page brought along. It is used once: the
 * page forgets it, so that a reload or Back does not show a solved one again.
 */
export function useGivenScramble(): string | undefined {
  const { state } = useLocation();
  const navigate = useNavigate();
  const given = (state as TimerLocationState | null)?.scramble;
  const [scramble] = useState(given);

  useEffect(() => {
    if (given) void navigate('.', { replace: true, state: null });
  }, [given, navigate]);

  return scramble;
}
