// What the TV's home screen is told about the small picture, with a bus that is made up.
import { describe, expect, it, vi } from 'vitest';
import type { Bus } from '../src/main/dbus';
import { createTvHome } from '../src/main/tv-home';

const settled = () => new Promise((done) => setTimeout(done, 0));

function bus(answer: () => Promise<unknown[]> = () => Promise.resolve([])) {
  const said: string[] = [];
  const open = vi.fn(() =>
    Promise.resolve({
      call: (call: { member: string; body?: unknown[] }) => {
        said.push([call.member, ...(call.body ?? [])].join(' '));
        return answer();
      },
      close: () => said.push('closed'),
    } as unknown as Bus),
  );
  return { said, open };
}

describe('telling the home screen of a TV about the small picture', () => {
  it('says it in order, over one connection', async () => {
    const { said, open } = bus();
    const home = createTvHome(true, open);
    home.tell('can');
    home.tell('keeps');
    home.tell('none');
    await settled();
    expect(said).toEqual(['Keeps can', 'Keeps keeps', 'Keeps none']);
    expect(open).toHaveBeenCalledOnce();
  });
  it('asks for the corner', async () => {
    const { open } = bus(() => Promise.resolve(['{"spot":"top right"}']));
    expect(await createTvHome(true, open).corner()).toBe('top right');
  });
  it('says nothing anywhere else', async () => {
    const { open } = bus();
    const home = createTvHome(false, open);
    home.tell('can');
    expect(await home.corner()).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });
  it('goes on without an answer, and connects anew the next time', async () => {
    const complained = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { said, open } = bus(() => Promise.reject(new Error('nobody there')));
    const home = createTvHome(true, open);
    expect(await home.corner()).toBeNull();
    home.tell('can');
    await settled();
    expect(open).toHaveBeenCalledTimes(2);
    expect(said.filter((one) => one === 'closed')).toHaveLength(2);
    expect(complained).toHaveBeenCalled();
    complained.mockRestore();
  });
});
