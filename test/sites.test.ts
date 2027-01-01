// Settings of one site, changed in an ordinary tab and in a private one (src/shared/sites.ts).
import { describe, expect, it } from 'vitest';
import { changeSettings, type SiteSettings } from '../src/shared/sites';

describe("changing a site's settings", () => {
  it('changes what is saved, and drops a site with nothing left', () => {
    const kept: Record<string, SiteSettings> = {};
    expect(changeSettings(kept, null, 'a.test', (s) => (s.zoom = 1.25))).toBe(true);
    expect(kept).toEqual({ 'a.test': { zoom: 1.25 } });
    changeSettings(kept, null, 'a.test', (s) => delete s.zoom);
    expect(kept).toEqual({});
  });
  it('in a private tab leaves what is saved as it was, and starts from it', () => {
    const kept: Record<string, SiteSettings> = { 'a.test': { zoom: 1.5, answers: { camera: 'granted' } } };
    const own: Record<string, SiteSettings> = {};
    expect(changeSettings(kept, own, 'a.test', (s) => (s.desktop = true))).toBe(false);
    expect(changeSettings(kept, own, 'b.test', (s) => (s.zoom = 2))).toBe(false);
    expect(kept).toEqual({ 'a.test': { zoom: 1.5, answers: { camera: 'granted' } } });
    expect(own).toEqual({ 'a.test': { zoom: 1.5, desktop: true }, 'b.test': { zoom: 2 } });
  });
  it('put back to the usual in a private tab, stays so there whatever is saved', () => {
    const own: Record<string, SiteSettings> = {};
    changeSettings({ 'a.test': { zoom: 1.5 } }, own, 'a.test', (s) => delete s.zoom);
    expect(own).toEqual({ 'a.test': {} });
  });
});
