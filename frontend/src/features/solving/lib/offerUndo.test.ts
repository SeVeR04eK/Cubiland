import { beforeEach, describe, expect, it, vi } from 'vitest';

import { toast } from '@/shared/ui';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { endUndo, offerUndo } from './offerUndo';

const offers = () => useToastStore.getState().toasts;

describe('offerUndo', () => {
  beforeEach(() => useToastStore.setState({ toasts: [] }));

  it('stays until the user has dealt with it', () => {
    offerUndo(vi.fn());
    expect(offers()).toMatchObject([{ title: 'Solve deleted', persistent: true }]);
  });

  it('is only made for the solve that was deleted last', () => {
    const undo = vi.fn();
    offerUndo(vi.fn());
    offerUndo(undo);

    expect(offers()).toHaveLength(1);
    offers()[0]?.action?.onSelect();
    expect(undo).toHaveBeenCalledOnce();
  });

  it('is taken away without the other messages', () => {
    offerUndo(vi.fn());
    toast.info('Copied');

    endUndo();
    endUndo();

    expect(offers()).toMatchObject([{ title: 'Copied' }]);
  });
});
