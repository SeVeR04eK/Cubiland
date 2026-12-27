import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SOLVED_CUBE } from '@/shared/lib/cubeState';

import type { VideoPart } from '../api/types';
import { videoFrom } from '../lib/video';
import { VideoPlayer } from './VideoPlayer';

const PARTS: VideoPart[] = [
  { title: 'Start', scenes: [{ type: 'paragraph', text: 'Take a cube.' }] },
  {
    title: 'Insert it',
    scenes: [
      { type: 'moves', notation: 'R U', description: 'Do both.' },
      { type: 'image', src: '/lessons/cfop/cross.svg', alt: 'A cross', caption: 'The result' },
    ],
  },
];
const video = videoFrom(PARTS, { cube: { state: SOLVED_CUBE }, isResult: false });

const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Position' });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const pass = (time: number) => act(() => vi.advanceTimersByTime(time));

describe('VideoPlayer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('plays, pauses and goes on', () => {
    render(<VideoPlayer video={video} label="Video" />);
    pass(1000);
    expect(slider()).toHaveValue('0');

    fireEvent.click(button('Play'));
    pass(1000);
    const paused = slider().valueAsNumber;
    expect(paused).toBeGreaterThan(900);
    fireEvent.click(button('Pause'));
    pass(1000);
    expect(slider().valueAsNumber).toBe(paused);

    fireEvent.click(button('Play'));
    pass(500);
    expect(slider().valueAsNumber).toBeGreaterThan(paused);
  });

  it('shows the captions, the moves and the pictures at their time', () => {
    render(<VideoPlayer video={video} label="Video" />);
    expect(screen.getByText('Take a cube.')).toBeInTheDocument();
    expect(slider()).toHaveAttribute('aria-valuetext', '0:00 of 0:08, Start');

    fireEvent.change(slider(), { target: { value: video.scenes[1]!.moves[1]!.start } });
    expect(screen.getByText('Do both.')).toBeInTheDocument();
    expect(screen.getByText('U')).toHaveClass(/current/);
    expect(screen.getByText('R')).not.toHaveClass(/current/);
    expect(slider()).toHaveAttribute('aria-valuetext', '0:04 of 0:08, Insert it');

    fireEvent.change(slider(), { target: { value: video.scenes[2]!.start } });
    expect(screen.getByText('The result')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'A cross' })).toBeInTheDocument();
  });

  it('stops at the end and can begin again', () => {
    render(<VideoPlayer video={video} label="Video" playsAtOnce />);
    pass(video.duration + 1000);
    expect(slider().valueAsNumber).toBeCloseTo(video.duration);

    fireEvent.click(button('Play again'));
    pass(100);
    expect(slider().valueAsNumber).toBeLessThan(200);
    expect(button('Pause')).toBeInTheDocument();
  });

  it('is moved and played with the keys', () => {
    render(<VideoPlayer video={video} label="Video" />);

    fireEvent.keyDown(slider(), { key: 'ArrowRight' });
    expect(slider()).toHaveValue('5000');
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    fireEvent.keyDown(slider(), { key: 'ArrowLeft' });
    expect(slider()).toHaveValue('0');
    fireEvent.keyDown(slider(), { key: ' ' });
    expect(button('Pause')).toBeInTheDocument();
  });

  it('plays slower and faster', () => {
    render(<VideoPlayer video={video} label="Video" playsAtOnce />);
    fireEvent.click(button('Speed: 1×'));
    fireEvent.click(button('Speed: 0.5×'));
    fireEvent.click(button('Speed: 1.5×'));
    pass(1000);
    expect(slider().valueAsNumber).toBeGreaterThan(1800);

    fireEvent.click(button('Speed: 2×'));
    expect(button('Speed: 1×')).toBeInTheDocument();
  });

  it('offers the full screen only where it is possible', () => {
    const { unmount } = render(<VideoPlayer video={video} label="Video" />);
    expect(screen.queryByRole('button', { name: 'Full screen' })).not.toBeInTheDocument();
    unmount();

    const requestFullscreen = vi.fn(() => Promise.resolve());
    Object.assign(HTMLElement.prototype, { requestFullscreen });
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });
    render(<VideoPlayer video={video} label="Video" />);
    fireEvent.click(button('Full screen'));
    expect(requestFullscreen).toHaveBeenCalledOnce();

    Reflect.deleteProperty(document, 'fullscreenEnabled');
    Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
  });

  it('keeps the screen on only while it plays', async () => {
    const release = vi.fn(() => Promise.resolve());
    const request = vi.fn(() => Promise.resolve({ release }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    render(<VideoPlayer video={video} label="Video" />);
    expect(request).not.toHaveBeenCalled();

    fireEvent.click(button('Play'));
    await act(async () => undefined);
    expect(request).toHaveBeenCalledExactlyOnceWith('screen');
    expect(release).not.toHaveBeenCalled();
    fireEvent.click(button('Pause'));
    expect(release).toHaveBeenCalledOnce();

    Reflect.deleteProperty(navigator, 'wakeLock');
  });
});
