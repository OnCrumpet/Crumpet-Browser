// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { stepButton } from '../src/chrome/parts';

describe('a button that goes one step along something with an end', () => {
  it('is an ordinary button while there is a step to take', () => {
    const press = vi.fn();
    const b = stepButton('bigger', 'Bigger', press, null);
    b.click();
    expect(press).toHaveBeenCalledOnce();
    expect([b.textContent, b.getAttribute('aria-label'), b.getAttribute('aria-disabled')]).toEqual([
      'Bigger',
      null,
      null,
    ]);
  });
  it('at the end is passed over like any other that cannot be pressed', () => {
    expect(stepButton('bigger', 'Bigger', vi.fn(), 'this is the biggest').disabled).toBe(true);
  });
  it('but keeps the highlight when it was the one pressed, does nothing, and says why', () => {
    const press = vi.fn();
    document.body.innerHTML = '<button id="bigger" data-longboard-focus>Bigger</button>';
    const b = stepButton('bigger', 'Bigger', press, 'this is the biggest');
    b.click();
    expect(press).not.toHaveBeenCalled();
    expect(b.disabled).toBe(false);
    expect(b.getAttribute('aria-disabled')).toBe('true');
    expect(b.getAttribute('aria-label')).toBe('Bigger: this is the biggest');
  });
});
