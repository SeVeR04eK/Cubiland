import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recognitionOf } from '@/features/algorithms';
import { setAuthState } from '@/features/identity/test/fixtures';
import { stubPhone } from '@/features/solving/test/fixtures';

import * as questions from '../lib/questions';
import { useStoredGroups } from '../model/chosenGroups';
import { renderPractice, stubPracticeApi } from '../test/fixtures';

const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
const group = (name: string) => screen.getByRole('button', { name });
const pressed = () =>
  within(screen.getByRole('group', { name: 'Cases' }))
    .getAllByRole('button', { pressed: true })
    .map(({ textContent }) => textContent);

const FIRST_GROUPS = ['Edges only', 'Corners only', 'Two neighbouring corners'];

describe('Name the case', () => {
  const create = vi.spyOn(questions, 'createQuestions');

  beforeEach(() => {
    create.mockClear();
    useStoredGroups.setState(useStoredGroups.getInitialState());
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  /** The questions of the drill on the screen. */
  const asked = () => create.mock.results.at(-1)!.value as questions.Question[];

  /** Answers one question with the keyboard, and gives back what was taken for what. */
  async function answer(index: number, isRight = true) {
    const { right, answers } = asked()[index]!;
    const given = answers.find((item) => (item === right) === isRight)!;
    await userEvent.keyboard(String(answers.indexOf(given) + 1));
    return { right, given };
  }

  describe('the choice of cases', () => {
    it('begins with the first three groups and counts the cases', async () => {
      stubPracticeApi();
      renderPractice();

      expect(await screen.findByText('13 of 21 cases')).toBeInTheDocument();
      expect(pressed()).toEqual(FIRST_GROUPS);

      await userEvent.click(group('Three corners'));
      expect(screen.getByText('17 of 21 cases')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('link', { name: 'Start ten questions' }));
      await heading('Which case is this?');
      expect(create.mock.lastCall![0]).toHaveLength(17);
    });

    it('needs at least one group', async () => {
      stubPracticeApi();
      const router = renderPractice();
      await screen.findByText('13 of 21 cases');

      for (const name of FIRST_GROUPS) await userEvent.click(group(name));
      expect(screen.getByText('Choose at least one group')).toBeInTheDocument();
      const start = screen.getByRole('button', { name: 'Start ten questions' });
      expect(start).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(start);
      expect(router.state.location.pathname).toBe('/practice');

      for (const name of FIRST_GROUPS) await userEvent.click(group(name));
      expect(screen.getByRole('link', { name: 'Start ten questions' })).toBeInTheDocument();
    });

    it('can be made from OLL, and keeps the groups of both sets', async () => {
      stubPracticeApi();
      renderPractice();
      await screen.findByText('13 of 21 cases');

      await userEvent.click(screen.getByRole('radio', { name: 'OLL' }));
      expect(screen.getByText('7 of 57 cases')).toBeInTheDocument();
      expect(pressed()).toEqual(['Cross']);
      await userEvent.click(group('Fish'));
      expect(screen.getByText('11 of 57 cases')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('radio', { name: 'PLL' }));
      expect(pressed()).toEqual(FIRST_GROUPS);
      await userEvent.click(screen.getByRole('radio', { name: 'OLL' }));
      expect(pressed()).toEqual(['Cross', 'Fish']);

      await userEvent.click(screen.getByRole('link', { name: 'Start ten questions' }));
      await heading('Which case is this?');
      expect(create.mock.lastCall![0].map(({ set }) => set)).toEqual(Array(11).fill('OLL'));
    });

    it('keeps the groups that were stored before there was OLL', async () => {
      localStorage.setItem(
        'cubiland-practice-cases',
        JSON.stringify({ state: { groups: ['Corners only'] }, version: 0 }),
      );
      await useStoredGroups.persist.rehydrate();
      stubPracticeApi();
      renderPractice();

      expect(await screen.findByText('3 of 21 cases')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('radio', { name: 'OLL' }));
      expect(pressed()).toEqual(['Cross']);
    });

    it('is a dialog on a phone', async () => {
      stubPhone();
      stubPracticeApi();
      renderPractice();

      await userEvent.click(await screen.findByRole('button', { name: 'Choose cases' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Cases' }));
      await userEvent.click(dialog.getByRole('button', { name: 'Edges only' }));
      await userEvent.click(dialog.getByRole('button', { name: 'Done' }));
      expect(screen.getAllByText('9 of 21 cases')[0]).toBeInTheDocument();
    });
  });

  it('gives the other name of an OLL case with its number', async () => {
    useStoredGroups.setState({ set: 'OLL' });
    stubPracticeApi();
    renderPractice('/practice/name-the-case/run');
    await heading('Which case is this?');

    const { right } = asked()[0]!;
    await userEvent.click(screen.getByRole('button', { name: `${right.name} ${right.nickname}` }));
    expect(await heading(new RegExp(`^Right, that is ${right.name}\\.`))).toBeInTheDocument();
    expect(screen.getByText(recognitionOf(right))).toBeInTheDocument();
  });

  it('explains each answer and waits before the next question', async () => {
    stubPracticeApi();
    renderPractice('/practice/name-the-case/run');
    await heading('Which case is this?');
    expect(screen.getByText('Question 1 of 10')).toBeInTheDocument();

    const first = await answer(0);
    expect(
      await heading(new RegExp(`^Right, that is ${first.right.name}\\. \\d+\\.\\d seconds\\.$`)),
    ).toBeInTheDocument();
    expect(screen.getByText('Question 1 of 10')).toBeInTheDocument();
    expect(screen.getByText(recognitionOf(first.right))).toBeInTheDocument();
    expect(screen.getByLabelText(`The moves of ${first.right.name}`)).toHaveTextContent(
      first.right.moves,
    );

    // The button has the focus, so the spacebar presses it.
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(await heading('Which case is this?')).toHaveFocus();
    expect(screen.getByText('Question 2 of 10')).toBeInTheDocument();

    const second = await answer(1, false);
    expect(
      await heading(`No, that is ${second.right.name}, not ${second.given.name}.`),
    ).toBeInTheDocument();

    // It also does so after a click somewhere else.
    await userEvent.click(document.body);
    await userEvent.keyboard(' ');
    expect(await screen.findByText('Question 3 of 10')).toBeInTheDocument();
  });

  it('shows and saves the result, and practises what was missed', async () => {
    const api = stubPracticeApi();
    renderPractice('/practice/name-the-case/run');
    await heading('Which case is this?');

    const answers = [];
    for (let index = 0; index < 10; index += 1) {
      answers.push(await answer(index, index !== 2 && index !== 6));
      if (index < 9) await userEvent.click(screen.getByRole('button', { name: 'Next question' }));
    }
    await userEvent.click(screen.getByRole('button', { name: 'See the result' }));

    expect(await heading('8 of 10 right')).toBeInTheDocument();
    const list = within(screen.getByRole('list', { name: 'The questions' }));
    expect(
      list.getAllByRole('listitem').map((item) => item.querySelector('p')?.textContent),
    ).toEqual(
      answers.map(({ right, given }) =>
        right === given ? right.name : `${right.name}, not ${given.name}`,
      ),
    );
    const [third, seventh] = [answers[2]!, answers[6]!];
    const names = `${third.right.name} and ${seventh.right.name}`;
    expect(screen.getByText(new RegExp(`${names} are the two to look at`))).toBeInTheDocument();
    const comparison = within(
      screen.getByRole('heading', { name: `${third.right.name} or ${third.given.name}?` })
        .parentElement!,
    );
    expect(comparison.getByText(recognitionOf(third.right))).toBeInTheDocument();
    expect(comparison.getByText(recognitionOf(third.given))).toBeInTheDocument();

    await waitFor(() => expect(api.saved).toHaveLength(1));
    expect(api.saved[0]).toMatchObject({
      drill: 'NAME_THE_CASE',
      attempt_count: 10,
      success_count: 8,
      average_ms: expect.any(Number),
    });

    await userEvent.click(screen.getByRole('link', { name: `Practise ${names}` }));
    await heading('Which case is this?');
    expect(create.mock.lastCall![0]).toEqual([third.right, seventh.right]);
  });
});
