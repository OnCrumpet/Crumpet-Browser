// What a page may open in place of itself, and reading a form to send it again (src/shared/site-windows.ts).
import { describe, expect, it } from 'vitest';
import { PRESS_COUNTS_MS, readForm, windowAnswer, type WindowAsk } from '../src/shared/site-windows';

const ask = (more: Partial<WindowAsk>) =>
  windowAnswer({
    asker: 'site.test',
    here: 'site.test',
    target: 'other.test',
    sincePress: null,
    strangers: false,
    ...more,
  });

describe('a page that asks for a new window', () => {
  it('opens what the person has just pressed for', () => {
    expect(ask({ sincePress: 200 })).toBe('open');
    expect(ask({ sincePress: 200, asker: null })).toBe('open');
  });
  it('is asked about when nothing was pressed, or not lately', () => {
    expect(ask({})).toBe('ask');
    expect(ask({ sincePress: PRESS_COUNTS_MS + 1 })).toBe('ask');
  });
  it('may open its own site by itself', () => {
    expect(ask({ target: 'site.test' })).toBe('open');
  });
  it("is refused for another site's frame, pressed or not", () => {
    expect(ask({ asker: 'ads.test' })).toBe('refuse');
    expect(ask({ asker: 'ads.test', sincePress: 10 })).toBe('refuse');
  });
  it('is asked about when a frame of another site may be hiding behind it, wherever it leads', () => {
    expect(ask({ asker: null, strangers: true, sincePress: 10 })).toBe('ask');
    expect(ask({ asker: null, strangers: true, target: 'site.test' })).toBe('ask');
    // The page says who it is: its frames do not matter.
    expect(ask({ strangers: true, sincePress: 10 })).toBe('open');
  });
  it("is left alone on an extension's own page", () => {
    expect(ask({ here: null, asker: null })).toBe('open');
  });
});

describe('a form sent to a new window', () => {
  it('is read whole, byte for byte', () => {
    expect(readForm('application/x-www-form-urlencoded', 'name=Ann+Lee&note=caf%C3%A9%0D%0A&empty=&bare')).toEqual({
      type: 'application/x-www-form-urlencoded',
      fields: [
        { name: 'name', value: 'Ann Lee' },
        { name: 'note', value: 'caf\u00c3\u00a9\r\n' },
        { name: 'empty', value: '' },
        { name: 'bare', value: '' },
      ],
    });
    expect(readForm('application/x-www-form-urlencoded', '')?.fields).toEqual([]);
  });
  const part = (heading: string, value: string) =>
    `--mark\r\nContent-Disposition: form-data; ${heading}\r\n\r\n${value}\r\n`;
  it('is read in its parts, with an empty file field', () => {
    const body =
      part('name="a%22b"', 'one\r\n--two') +
      part('name="file"; filename=""\r\nContent-Type: application/octet-stream', '') +
      '--mark--\r\n';
    const fields = [
      { name: 'a"b', value: 'one\r\n--two' },
      { name: 'file', value: '', file: true },
    ];
    expect(readForm('multipart/form-data', body, 'mark')).toEqual({ type: 'multipart/form-data', fields });
    expect(readForm('multipart/form-data; boundary=mark', body)?.fields).toEqual(fields);
  });
  it('is not read when it cannot be sent again as it was', () => {
    expect(readForm('text/plain', 'a=b')).toBeNull();
    expect(readForm('multipart/form-data', 'x')).toBeNull();
    expect(readForm('multipart/form-data', part('name="a"', 'cut short'), 'mark')).toBeNull();
    const file = part('name="f"; filename="photo.png"\r\nContent-Type: image/png', 'bytes') + '--mark--\r\n';
    expect(readForm('multipart/form-data', file, 'mark')).toBeNull();
  });
});
