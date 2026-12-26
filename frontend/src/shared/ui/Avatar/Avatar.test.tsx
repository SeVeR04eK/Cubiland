import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Avatar } from './Avatar';

describe('Avatar', () => {
  it('is a cube face without a picture', () => {
    const { container } = render(<Avatar name="Yiheng" size={96} />);

    expect(container.querySelector('svg')).toHaveAttribute('width', '96');
    expect(container.querySelector('img')).toBeNull();
  });

  it('shows the picture, and the cube face when it cannot be loaded', () => {
    const { container, rerender } = render(<Avatar name="Yiheng" picture="/one" size={96} />);

    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('svg')).toBeInTheDocument();

    rerender(<Avatar name="Yiheng" picture="/two" size={96} />);
    expect(container.querySelector('img')).toHaveAttribute('src', '/two');
  });
});
