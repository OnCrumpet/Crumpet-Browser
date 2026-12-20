// What the window does when Crumpet Browser is started again while it runs
// (an entry in the TV's app list, another program handing it an address).
// Pure, so it is unit-tested; main/index.ts does the steps.
//
// Asking a full-screen window to "restore" takes it out of full screen on
// Linux: on Plasma Bigscreen an address handed over left a 1280x720 window
// with a title bar (seen 2026-12-19). So it is restored only when it is
// minimised, and put back in full screen when it was in full screen before,
// or was taken off the screen from full screen (browser/away.ts).

export type ForwardStep = 'restore' | 'show' | 'fullscreen' | 'focus';

export function bringForward(w: {
  minimized: boolean;
  fullScreen: boolean;
  /** Taken off the screen or minimised by Crumpet Browser while it was in full screen. */
  awayFromFullScreen: boolean;
}): ForwardStep[] {
  const steps: ForwardStep[] = [];
  if (w.minimized) steps.push('restore');
  steps.push('show');
  if (w.fullScreen || w.awayFromFullScreen) steps.push('fullscreen');
  steps.push('focus');
  return steps;
}
