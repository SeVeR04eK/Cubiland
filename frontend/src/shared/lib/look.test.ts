import { afterEach, describe, expect, it } from 'vitest';

import { FIRST_LOOK, followLook, setLook, tryLook } from './look';

describe('followLook', () => {
  afterEach(() => {
    setLook(FIRST_LOOK);
    tryLook({});
  });

  it('shows what is in use, and in its place what is tried on', () => {
    const root = document.createElement('html');
    const stop = followLook(root);
    expect(root.dataset).toMatchObject({ digits: 'DIGITS_ROUND', mat: 'MAT_SLATE' });

    setLook({ ...FIRST_LOOK, mat: 'MAT_MOSS' });
    tryLook({ digits: 'DIGITS_HEAVY' });
    expect(root.dataset).toMatchObject({ digits: 'DIGITS_HEAVY', mat: 'MAT_MOSS' });

    tryLook({});
    expect(root.dataset.digits).toBe('DIGITS_ROUND');

    stop();
    setLook(FIRST_LOOK);
    expect(root.dataset.mat).toBe('MAT_MOSS');
  });

  it('remembers only what is in use', () => {
    setLook({ ...FIRST_LOOK, mat: 'MAT_NIGHT' });
    tryLook({ mat: 'MAT_BRICK' });

    const stored: unknown = JSON.parse(localStorage.getItem('cubiland-look')!);
    expect(stored).toMatchObject({ state: { look: { mat: 'MAT_NIGHT' } } });
    expect(stored).not.toHaveProperty('state.trying');
  });
});
