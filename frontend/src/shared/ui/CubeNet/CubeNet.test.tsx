import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CubeNet } from './CubeNet';

describe('CubeNet', () => {
  it('draws the 54 stickers in their colours, hidden from assistive technology', () => {
    const { container } = render(
      <CubeNet
        state={{
          U: 'WWWWWWWWW',
          L: 'OOOOOOOOO',
          F: 'GGGGGGGGG',
          R: 'RRRRRRRRR',
          B: 'BBBBBBBBB',
          D: 'YYYYYYYYY',
        }}
      />,
    );

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    const stickers = [...container.querySelectorAll('rect')];
    expect(stickers).toHaveLength(54);
    expect(stickers[0]?.style.fill).toBe('var(--sticker-white)');
  });
});
