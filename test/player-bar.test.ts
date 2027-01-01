// Crumpet Browser's own controls over videos: what is on them and who gets them (docs/PLAYERS.md).
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { barButtons, barMove, barPlace, sameLength, wantsBar } from '../src/shared/player-bar';
import {
  isNextName,
  isPlayName,
  isSkipName,
  isSubtitlesName,
  nextButton,
  subtitlesButton,
} from '../src/layer/player-buttons';
import { parseSites, sitesWithControls } from '../src/shared/sites';
import { parseConfig } from '../src/shared/config';

const ALL = { seekable: true, skip: true, next: true, subtitles: true };
const LIVE = { seekable: false, skip: false, next: false, subtitles: false };

describe('the buttons on the bar', () => {
  it("shows only what the player can do, and always Play and the way to the site's own controls", () => {
    expect(barButtons(ALL)).toEqual(['back', 'play', 'forward', 'skip', 'next', 'subtitles', 'site']);
    expect(barButtons(LIVE)).toEqual(['play', 'site']);
  });
  it('the arrows go along the row, stop at its ends, and go up to the line where there is one', () => {
    const row = barButtons(ALL);
    expect(barMove('play', 'right', row, true)).toBe('forward');
    expect(barMove('back', 'left', row, true)).toBeNull();
    expect(barMove('site', 'right', row, true)).toBeNull();
    expect(barMove('play', 'down', row, true)).toBeNull();
    expect(barMove('next', 'up', row, true)).toBe('progress');
    expect(barMove('play', 'up', barButtons(LIVE), false)).toBeNull();
  });
  it('on the line left and right skip, and down goes to Play', () => {
    expect(barMove('progress', 'left', barButtons(ALL), true)).toBe('seek');
    expect(barMove('progress', 'right', barButtons(ALL), true)).toBe('seek');
    expect(barMove('progress', 'down', barButtons(ALL), true)).toBe('play');
  });
  it('the highlight goes to Play when what it was on has gone', () => {
    expect(barPlace('skip', barButtons({ ...ALL, skip: false }), true)).toBe('play');
    expect(barPlace('progress', barButtons(LIVE), false)).toBe('play');
    expect(barPlace('next', barButtons(ALL), true)).toBe('next');
  });
});

describe('who gets the bar', () => {
  it('every site, until the person says otherwise; what they chose for a site comes first', () => {
    expect(wantsBar(undefined, undefined)).toBe(true);
    expect(wantsBar(false, undefined)).toBe(false);
    expect(wantsBar(undefined, { playerBar: false })).toBe(false);
    expect(wantsBar(false, { playerBar: true })).toBe(true);
  });
  it('the choices are kept, and nothing that is no choice', () => {
    const sites = parseSites({
      'b.example': { playerBar: false },
      'a.example': { playerBar: true },
      'c.example': { playerBar: 'no' },
    });
    expect(sitesWithControls(sites)).toEqual([
      { site: 'a.example', ours: true },
      { site: 'b.example', ours: false },
    ]);
    expect(parseConfig({ playerBar: false }).config.playerBar).toBe(false);
    expect(parseConfig({ playerBar: 'no' }).config.playerBar).toBeUndefined();
  });
  it('a film after an advertisement is something else, a live stream that goes on is not', () => {
    expect(sameLength(30, 5400)).toBe(false);
    expect(sameLength(3600, 3610)).toBe(true);
    expect(sameLength(Infinity, Infinity)).toBe(true);
    expect(sameLength(30, Infinity)).toBe(false);
  });
});

describe("the site's own buttons, by their names", () => {
  it('subtitles', () => {
    for (const name of [
      'Subtitles/closed captions (c)',
      'CC',
      'Audio & Subtitles',
      'Untertitel',
      'Sous-titres',
      '字幕',
    ])
      expect(isSubtitlesName(name), name).toBe(true);
    for (const name of ['Subtitles/closed captions unavailable', 'Settings', 'Success'])
      expect(isSubtitlesName(name), name).toBe(false);
  });
  it('the next video, and no other kind of next', () => {
    for (const name of ['Next', 'Next video', 'Next (SHIFT+n)', 'Play next episode', 'Nächste Folge', '次の動画'])
      expect(isNextName(name), name).toBe(true);
    for (const name of ['Next slide', 'Next navigation options', 'Next page'])
      expect(isNextName(name), name).toBe(false);
  });
  it('skips only what the site offers to skip, never a skip through the video or a countdown', () => {
    for (const name of ['Skip', 'Skip Ad', 'Skip intro', 'Werbung überspringen', "Passer l'annonce", 'スキップ'])
      expect(isSkipName(name), name).toBe(true);
    for (const name of [
      'Skip back 10 seconds',
      'Skip forward 10 seconds',
      'Skip in 5',
      'Skip to content',
      'Skip navigation',
    ])
      expect(isSkipName(name), name).toBe(false);
  });
  it('play and pause, and not a list or a speed that begins with the same word', () => {
    for (const name of [
      'Pause',
      'Play (k)',
      'Pause keyboard shortcut k',
      'Abspielen',
      'Lecture',
      'Mettre en pause',
      'Reproducir vídeo',
      '再生',
      '暂停',
      'Воспроизвести',
      'تشغيل',
      'चलाएँ',
    ])
      expect(isPlayName(name), name).toBe(true);
    for (const name of [
      'Play all',
      'Playlist',
      'Playback speed',
      'Play next episode',
      'Wiedergabeliste',
      'Wiedergabegeschwindigkeit',
      '播放列表',
      '再生速度',
      'Play trailer',
    ])
      expect(isPlayName(name), name).toBe(false);
  });
  it('a button that is switched off is no button', () => {
    document.body.innerHTML = `<div id="p"><button aria-label="Next video" disabled></button><button title="Subtitles"></button></div>`;
    const player = document.getElementById('p')!;
    expect(nextButton(player)).toBeNull();
    expect(subtitlesButton(player)?.title).toBe('Subtitles');
  });
});
