import { useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router';

/**
 * A text that also stands in the address after "?", so that it is there again
 * when the page is opened or returned to. The state answers at once: the address
 * alone comes too late for a field that someone types in.
 */
export function useAddressState(name: string): [string, (value: string) => void] {
  const [params, setParams] = useSearchParams();
  // Its own changes replace the address; every other one comes from a link or from going back.
  const isOwn = useNavigationType() === 'REPLACE';
  const inAddress = params.get(name) ?? '';
  const [value, setValue] = useState(inAddress);
  const [seen, setSeen] = useState(inAddress);

  if (inAddress !== seen) {
    setSeen(inAddress);
    if (!isOwn) setValue(inAddress);
  }

  function change(next: string) {
    setValue(next);
    const changed = new URLSearchParams(params);
    if (next) changed.set(name, next);
    else changed.delete(name);
    setParams(changed, { replace: true, preventScrollReset: true });
  }

  return [value, change];
}
