import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { VOICE_MODEL_FILES } from '../src/shared/voice';

vi.mock('electron', () => ({}));
const { Voice } = await import('../src/main/voice');

describe('removing the speech model', () => {
  const model = () => {
    const modelDir = join(mkdtempSync(join(tmpdir(), 'longboard-voice-')), 'voice-model');
    mkdirSync(modelDir);
    for (const { name } of VOICE_MODEL_FILES)
      for (const file of [name, `${name}.part`]) writeFileSync(join(modelDir, file), 'x');
    const voice = new Voice({ modelDir, distDir: '', engineDir: '', fetch, event: () => undefined });
    return { modelDir, voice };
  };
  it('leaves nothing of it, and can be asked for twice', () => {
    const { modelDir, voice } = model();
    voice.removeModel();
    voice.removeModel();
    expect(existsSync(modelDir)).toBe(false);
  });
  it('leaves everything else that is in the folder', () => {
    const { modelDir, voice } = model();
    mkdirSync(join(modelDir, 'pictures'));
    writeFileSync(join(modelDir, 'pictures', 'cat.png'), 'x');
    writeFileSync(join(modelDir, 'letter.txt'), 'x');
    voice.removeModel();
    expect(readdirSync(modelDir).sort()).toEqual(['letter.txt', 'pictures']);
    expect(readdirSync(join(modelDir, 'pictures'))).toEqual(['cat.png']);
  });
});
