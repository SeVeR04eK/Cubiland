import { describe, expect, it } from 'vitest';

import { practiseLabel, whatToLookAt } from './caseTexts';
import { caseOf } from './questions';

const cases = (...names: string[]) => names.map((name) => caseOf(`pll-${name}`)!);

describe('the texts about missed cases', () => {
  it.each([
    [cases(), 'You knew every one of them.'],
    [cases('f'), 'F is the one to look at again.'],
    [cases('ra', 'f'), 'Ra and F are the two to look at again.'],
    [cases('ra', 'f', 't'), 'Three cases are worth another look.'],
  ])('say what to look at', (missed, text) => {
    expect(whatToLookAt(missed)).toBe(text);
  });

  it.each([
    [cases('f'), 'Practise F'],
    [cases('ra', 'f'), 'Practise Ra and F'],
    [cases('ra', 'f', 't'), 'Practise these three'],
  ])('name the button', (missed, label) => {
    expect(practiseLabel(missed)).toBe(label);
  });
});
