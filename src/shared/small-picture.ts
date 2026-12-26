// The small second picture of a TV with Crumpet OS: the home screen there can
// show an app in a corner, over a film or a game. The app's window has not the
// keys then, but somebody watches it, so it is no reason to stop.

interface Size {
  width: number;
  height: number;
}

/** Whether a window of this size on this screen is that picture: at most half of the screen either way. */
export function isSmallPicture(window: Size, screen: Size): boolean {
  if (window.width <= 0 || window.height <= 0) return false;
  return window.width <= screen.width / 2 && window.height <= screen.height / 2;
}

/** The corners it can be in, by the names the home screen uses, in the order in which it is moved. */
export const CORNERS = ['bottom right', 'bottom left', 'top left', 'top right'] as const;
export type Corner = (typeof CORNERS)[number];

export function nextCorner(corner: Corner): Corner {
  return CORNERS[(CORNERS.indexOf(corner) + 1) % CORNERS.length]!;
}

/** The corner in the home screen's answer about its own small picture (JSON), or null when it names none. */
export function cornerIn(answer: unknown): Corner | null {
  if (typeof answer !== 'string') return null;
  try {
    const { spot } = JSON.parse(answer) as { spot?: unknown };
    return CORNERS.find((corner) => corner === spot) ?? null;
  } catch {
    return null;
  }
}

/**
 * Where a page is shown small over another page, inside the window: as large
 * and as far from the edge as the home screen has its own. Something of the
 * browser's own may need that corner: a panel lies along one side (`strip` is
 * its width, 0 for none), the on-screen keyboard along the bottom. In a
 * language read from the right the engine counts a view's place from the
 * right (`mirrored`), while the home screen's corners are those of the screen.
 */
export function smallPageBounds(
  window: Size,
  corner: Corner,
  { strip, side, keyboard, mirrored }: { strip: number; side: 'left' | 'right'; keyboard: boolean; mirrored: boolean },
): { x: number; y: number; width: number; height: number } {
  const edge = Math.round(window.height * 0.04);
  const width = Math.round(window.width * 0.3);
  const height = Math.round(window.height * 0.3);
  const left = corner.endsWith('left');
  const top = corner.startsWith('top') || keyboard;
  const [from, to] = side === 'left' ? [strip, window.width] : [0, window.width - strip];
  const x = left ? from + edge : to - width - edge;
  return {
    x: mirrored ? window.width - x - width : x,
    y: top ? edge : window.height - height - edge,
    width,
    height,
  };
}
