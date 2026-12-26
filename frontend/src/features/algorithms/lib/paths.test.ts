import { describe, expect, it } from 'vitest';

import { algorithmWithId } from './algorithms';
import { casePath, drillPath, listOf, listPath } from './paths';

const T = algorithmWithId('pll-t')!;

describe('paths', () => {
  it('leads to a case and keeps the search', () => {
    expect(casePath(T)).toBe('/algorithms/pll-t');
    expect(casePath(T, new URLSearchParams({ q: "R U R'", case: 'oll-1' }))).toBe(
      '/algorithms/pll-t?q=R+U+R%27',
    );
  });

  it('leads to the drill with the case', () => {
    expect(drillPath(T)).toBe('/practice/one-algorithm?case=pll-t');
  });

  it('leads back to the list with the search', () => {
    expect(listPath('pll-t')).toBe('/algorithms');
    expect(listPath('pll-t', '?q=T&other=1')).toBe('/algorithms?q=T');
    expect(listPath('pll-t', '?show=learned')).toBe('/algorithms?show=learned');
    expect(listPath('oll-33', '?q=T')).toBe('/algorithms/oll?q=T&case=oll-33');
  });

  it('leads to the first list from a case that does not exist', () => {
    expect(listOf('oll-99')).toBe('PLL');
    expect(listPath(undefined)).toBe('/algorithms');
  });
});
