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
