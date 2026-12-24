// What is built is made smaller (scripts/build.mjs), and some functions are
// handed to a page's own world as text: they must still stand alone there.
import vm from 'node:vm';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

/** The text of an exported function as it is in the built preloads. */
async function built(from: string, name: string): Promise<string> {
  const result = await build({
    stdin: { contents: `import { ${name} } from './${from}'; out(${name}.toString());`, resolveDir: process.cwd() },
    bundle: true,
    minify: true,
    write: false,
    target: 'es2022',
    platform: 'browser',
    format: 'iife',
  });
  let text = '';
  vm.runInNewContext(result.outputFiles[0]!.text, { out: (t: string) => (text = t) });
  return text;
}

describe('functions handed to a page as text, after the build has made them smaller', () => {
  it('the answers about sound are put right', async () => {
    const page = {
      MediaSource: { isTypeSupported: () => true },
      HTMLMediaElement: class {
        canPlayType(): string {
          return 'probably';
        }
      },
    };
    vm.runInNewContext(`(${await built('src/shared/audio-truth.ts', 'correctAudioAnswers')})()`, page);
    const says = page.MediaSource.isTypeSupported as (type: string) => boolean;
    expect([says('audio/mp4; codecs="ec-3"'), says('audio/mp4; codecs="mp4a.40.2"')]).toEqual([false, true]);
    expect((new page.HTMLMediaElement().canPlayType as (type: string) => string)('audio/mp4; codecs="ac-3"')).toBe('');
  });

  it('the answers about pictures use nothing that is not in the page', async () => {
    const text = await built('src/shared/video-truth.ts', 'correctVideoAnswers');
    const page = { MediaSource: { isTypeSupported: () => true } };
    // It says nothing of its own when something is missing, so what is looked at is that it changed the answer.
    vm.runInNewContext(`(${text})()`, page);
    const says = page.MediaSource.isTypeSupported as (type: string) => boolean;
    expect(says('video/mp4; codecs="avc1.640028"; width=1920; height=1080')).toBe(true);
    expect(says('video/mp4; codecs="avc1.640028"; width=99999; height=99999')).toBe(false);
  });
});
