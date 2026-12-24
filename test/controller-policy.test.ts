import { describe, expect, it } from 'vitest';
import { withControllers } from '../src/shared/controller-policy';

const now = (value: string) => withControllers({ 'Permissions-Policy': [value], 'X-Other': ['gamepad=()'] });
const older = (value: string) => withControllers({ 'feature-policy': [value] });

describe('a site that switches game controllers off', () => {
  it('has that word taken out, and the rest is what it said', () => {
    expect(now('camera=(), gamepad=(), geolocation=(self "https://maps.test")')).toEqual({
      'Permissions-Policy': ['camera=(), geolocation=(self "https://maps.test")'],
      'X-Other': ['gamepad=()'],
    });
    expect(now('gamepad=(self),camera=()')).toEqual({
      'Permissions-Policy': ['camera=()'],
      'X-Other': ['gamepad=()'],
    });
    expect(now('gamepad=()')).toEqual({ 'X-Other': ['gamepad=()'] });
    expect(now('camera=(), gamepad=();report-to=x')?.['Permissions-Policy']).toEqual(['camera=()']);
  });

  it('says so in the older header too', () => {
    expect(older("camera 'none'; gamepad 'none'; midi 'self' https://a.test")).toEqual({
      'feature-policy': ["camera 'none'; midi 'self' https://a.test"],
    });
    expect(older("gamepad 'none'")).toEqual({});
    expect(older("camera 'none', gamepad 'none'; midi 'none'")).toEqual({
      'feature-policy': ["camera 'none',midi 'none'"],
    });
  });

  it('several headers of the name are each looked at', () => {
    expect(withControllers({ 'permissions-policy': ['camera=()', 'gamepad=()'] })).toEqual({
      'permissions-policy': ['camera=()'],
    });
  });

  it('leaves everything else alone', () => {
    expect(withControllers({ 'permissions-policy': ['camera=()'], 'set-cookie': ['a=1', 'b=2'] })).toBeNull();
    expect(withControllers({})).toBeNull();
    // Named only as part of something else: a site's address, or a longer word.
    expect(now('camera=("https://gamepad.test"), gamepad-extra=()')).toBeNull();
    expect(now('camera=("https://a.test/?q=,gamepad=()")')).toBeNull();
  });
});
