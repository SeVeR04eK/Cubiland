import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';

/** Leaves for a page of the payment service, which has to be prepared first. */
export function usePaymentPage<Input>(prepare: (input: Input) => Promise<{ url: string }>) {
  const { mutate, isPending, isSuccess, error, reset } = useMutation({
    mutationFn: prepare,
    onSuccess: ({ url }) => window.location.assign(url),
  });

  useEffect(() => {
    // "Back" can show this page as it was left, with a button that still waits.
    function handleShow(event: PageTransitionEvent) {
      if (event.persisted) reset();
    }
    window.addEventListener('pageshow', handleShow);
    return () => window.removeEventListener('pageshow', handleShow);
  }, [reset]);

  return { open: mutate, isOpening: isPending || isSuccess, error };
}
