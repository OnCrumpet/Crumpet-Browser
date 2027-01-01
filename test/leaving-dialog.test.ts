// @vitest-environment jsdom
// While a pop-up closes, the look for a hidden highlight leaves the highlight alone (parts/dialogs.ts).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LayerCore } from '../src/layer/parts/core';
import { createDialogs } from '../src/layer/parts/dialogs';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it('does not look for a hidden highlight until the pop-up has been left', () => {
  const leaveHidden = vi.fn(() => false);
  const core = {
    view: window,
    doc: document,
    nav: { focused: null, leaveHidden, candidates: () => [], focus: () => true },
    inPlayer: () => false,
  } as unknown as LayerCore;
  const { leaveDialog } = createDialogs(core);
  // Just before a look, so that two of them fall into the wait of 600 ms.
  vi.advanceTimersByTime(450);
  leaveDialog();
  vi.advanceTimersByTime(590);
  expect(leaveHidden).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(leaveHidden).toHaveBeenCalledTimes(2);
});
