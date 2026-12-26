import { useMutation, useQueryClient } from '@tanstack/react-query';

import { setLook } from '@/shared/lib/look';

import { buyItem, coinsQuery, lookQuery, putToUse, shopQuery } from '../api/shopApi';

/** Buying an item, and putting one to use. */
export function useItemActions() {
  const queryClient = useQueryClient();
  const buy = useMutation({
    mutationFn: buyItem,
    onSuccess: (shop) => {
      queryClient.setQueryData(shopQuery().queryKey, shop);
      void queryClient.invalidateQueries({ queryKey: coinsQuery().queryKey });
    },
    // The shop on the screen may be old: it says now why nothing was bought.
    onError: () => queryClient.invalidateQueries({ queryKey: shopQuery().queryKey }),
  });
  const use = useMutation({
    mutationFn: putToUse,
    onSuccess: (look) => {
      queryClient.setQueryData(lookQuery().queryKey, look);
      setLook(look);
      const inUse: string[] = Object.values(look);
      queryClient.setQueryData(
        shopQuery().queryKey,
        (shop) =>
          shop && {
            ...shop,
            items: shop.items.map((item) => ({ ...item, is_in_use: inUse.includes(item.item) })),
          },
      );
    },
  });
  return { buy, use };
}
