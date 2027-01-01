import { describe, expect, it } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  homeAddress,
  onHomeNetwork,
  InTurn,
  MAX_PHONES,
  newPhoneId,
  newPhoneKey,
  openPhoneMessage,
  phonePage,
  PhoneNumbers,
  phoneUrl,
  sealPhoneMessage,
  type PhoneMessage,
} from '../src/shared/phone';
import { PhoneTyping } from '../src/main/phone';

describe('what a phone sends', () => {
  const key = newPhoneKey();
  it('opens with the key it was sealed with, and says one of the few things a phone may say', () => {
    expect(openPhoneMessage(key, sealPhoneMessage(key, 5, { t: 'text', v: 'héllo wörld' })!, () => 0)).toEqual({
      n: 5,
      phone: '',
      message: { t: 'text', v: 'héllo wörld' },
    });
    expect(openPhoneMessage(key, sealPhoneMessage(key, 6, { t: 'key', v: 'ok' })!, () => 5)?.message).toEqual({
      t: 'key',
      v: 'ok',
    });
    expect(openPhoneMessage(key, sealPhoneMessage(key, 7, { t: 'hello' })!, () => 6)?.message).toEqual({ t: 'hello' });
  });
  it('refuses a number past the most the phone could have reached, so one message cannot shut it out', () => {
    const most = (Date.now() + 86_400_000) * 1000;
    expect(
      openPhoneMessage(key, sealPhoneMessage(key, Date.now() * 1000, { t: 'hello' })!, () => 0, most),
    ).not.toBeNull();
    expect(
      openPhoneMessage(key, sealPhoneMessage(key, Number.MAX_SAFE_INTEGER, { t: 'hello' })!, () => 0, most),
    ).toBeNull();
  });
  it('does not open with another key, or when it has been altered', () => {
    const sealed = sealPhoneMessage(key, 1, { t: 'text', v: 'secret words' })!;
    expect(sealed).not.toContain('secret');
    expect(openPhoneMessage(newPhoneKey(), sealed, () => 0)).toBeNull();
    const flipped = sealed.slice(0, -2) + (sealed.endsWith('AA') ? 'BB' : 'AA');
    expect(openPhoneMessage(key, flipped, () => 0)).toBeNull();
    expect(openPhoneMessage(key, 'not sealed at all', () => 0)).toBeNull();
    expect(openPhoneMessage('short', sealed, () => 0)).toBeNull();
  });
  it('is not taken twice: a message heard on the network cannot be sent again', () => {
    const sealed = sealPhoneMessage(key, 10, { t: 'key', v: 'ok' })!;
    expect(openPhoneMessage(key, sealed, () => 9)).not.toBeNull();
    expect(openPhoneMessage(key, sealed, () => 10)).toBeNull();
  });
  it('is refused when it says anything else', () => {
    const odd = (m: unknown): string => sealPhoneMessage(key, 1, m as PhoneMessage)!;
    for (const m of [
      { t: 'key', v: 'F12' },
      { t: 'text', v: '' },
      { t: 'text', v: 'x'.repeat(2001) },
      { t: 'run', v: 'rm' },
      { t: 'text', v: 5 },
    ])
      expect(openPhoneMessage(key, odd(m), () => 0)).toBeNull();
  });
});

describe('two phones at once', () => {
  it('each have numbers of their own, whatever their clocks say', () => {
    const seen = new PhoneNumbers();
    seen.take('one', 500);
    seen.take('two', 90_000);
    expect([seen.after('one'), seen.after('two'), seen.after('three')]).toEqual([500, 90_000, 0]);
  });
  it('are remembered up to a number, and what one said before it was forgotten stays used up', () => {
    const seen = new PhoneNumbers();
    for (let i = 0; i <= MAX_PHONES; i++) seen.take(`phone ${i}`, 100 + i);
    expect(seen.after('phone 0')).toBe(100);
    expect(seen.after('phone 1')).toBe(101);
    // One never seen starts no lower than the forgotten one ended.
    expect(seen.after('new')).toBe(100);
  });
  it('are told apart by a name made up for each opening of the page', () => {
    const key = newPhoneKey();
    const [a, b] = [newPhoneId(), newPhoneId()];
    expect(a).not.toBe(b);
    expect(openPhoneMessage(key, sealPhoneMessage(key, 1, { t: 'hello' }, a)!, () => 0)?.phone).toBe(a);
    expect(openPhoneMessage(key, sealPhoneMessage(key, 1, { t: 'hello' }, 'x'.repeat(33))!, () => 0)).toBeNull();
  });
});

describe('what a phone sends quickly', () => {
  it('goes one at a time, in the order it was pressed', async () => {
    const turns = new InTurn();
    const done: string[] = [];
    const job = (name: string, ms: number) => async (): Promise<boolean> => {
      await new Promise((r) => setTimeout(r, ms));
      done.push(name);
      return true;
    };
    await Promise.all([turns.run(job('slow', 20)), turns.run(job('quick', 0))]);
    expect(done).toEqual(['slow', 'quick']);
  });
  it('is dropped behind one that failed, and what is pressed later goes', async () => {
    const turns = new InTurn();
    const lost = turns.run(async () => Promise.reject(new Error('no TV')));
    const waiting = turns.run(async () => true);
    expect([await lost, await waiting, await turns.run(async () => true)]).toEqual([false, false, true]);
  });
});

describe("this machine's address for the phone", () => {
  const v4 = (address: string) => [{ address, family: 'IPv4', internal: false }];
  it('is on a home network only where a home router gave it', () => {
    const on = (name: string, address: string): boolean => onHomeNetwork({ lo: [], [name]: v4(address) });
    expect([on('eth0', '192.168.1.20'), on('wlan0', '10.0.0.7'), on('en0', '172.20.10.2')]).toEqual([true, true, true]);
    expect([on('eth0', '203.0.113.9'), on('tun0', '10.8.0.2'), on('docker0', '172.17.0.1')]).toEqual([
      false,
      false,
      false,
    ]);
    expect(onHomeNetwork({ lo: [{ address: '10.0.0.1', family: 'IPv4', internal: true }] })).toBe(false);
  });
  it('is not that of an adapter for virtual machines, or of a VPN', () => {
    const wifi = { 'Wi-Fi': v4('192.168.1.20') };
    expect(homeAddress({ 'vEthernet (WSL)': v4('172.28.0.1'), ...wifi })).toBe('192.168.1.20');
    // One whose name says nothing: the way to the internet decides.
    expect(homeAddress({ 'Ethernet 3': v4('192.168.56.1'), ...wifi }, '192.168.1.20')).toBe('192.168.1.20');
    // With a VPN on, the way to the internet is the VPN, where no phone is.
    expect(homeAddress({ tun0: v4('10.8.0.2'), ...wifi }, '10.8.0.2')).toBe('192.168.1.20');
    // A bridge that is the way out is the home network, whatever its name.
    expect(homeAddress({ eth1: v4('192.168.56.1'), 'br-lan': v4('192.168.1.20') }, '192.168.1.20')).toBe(
      '192.168.1.20',
    );
    // With nothing better, one of those all the same.
    expect(homeAddress({ docker0: v4('172.17.0.1') })).toBe('172.17.0.1');
  });
  it('is the home-network one, not the machine talking to itself', () => {
    expect(
      homeAddress({
        lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
        eth0: [
          { address: 'fe80::1', family: 'IPv6', internal: false },
          { address: '192.168.1.20', family: 'IPv4', internal: false },
        ],
      }),
    ).toBe('192.168.1.20');
    expect(
      homeAddress({
        tun: [{ address: '100.64.0.2', family: 'IPv4', internal: false }],
        wlan0: [{ address: '10.0.0.7', family: 4, internal: false }],
      }),
    ).toBe('10.0.0.7');
    expect(homeAddress({ lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }] })).toBeNull();
  });
  it('says how the connection is to a screen reader, and what its field is for', () => {
    expect(phonePage()).toMatch(/<p id="state" role="status">/);
    expect(phonePage()).toMatch(/<textarea id="text" aria-label="Text for the TV"/);
  });

  it('carries the key after the "#", which a browser never sends', () => {
    expect(phoneUrl('192.168.1.20', 4000, 'KEY')).toBe('http://192.168.1.20:4000/#KEY');
    expect(phonePage()).not.toMatch(/https?:\/\//);
  });
});

describe('the server a phone talks to', () => {
  const script = join(mkdtempSync(join(tmpdir(), 'longboard-phone-')), 'phone.js');
  writeFileSync(script, '/* the page script */');
  it('serves the page and its script, takes sealed messages once, and nothing else', async () => {
    const took: PhoneMessage[] = [];
    let changed = 0;
    const phone = new PhoneTyping(
      script,
      (m) => took.push(m),
      () => (changed += 1),
    );
    expect(await phone.start('127.0.0.1')).toBe(true);
    try {
      const url = new URL(phone.url!);
      const key = url.hash.slice(1);
      const at = url.origin;
      const page = await fetch(`${at}/`);
      expect([
        page.status,
        (await page.text()).includes('Crumpet Browser remote'),
        page.headers.get('content-security-policy')?.includes("default-src 'none'"),
      ]).toEqual([200, true, true]);
      expect(await (await fetch(`${at}/app.js`)).text()).toBe('/* the page script */');
      expect((await fetch(`${at}/config.json`)).status).toBe(404);
      const post = (body: string): Promise<number> =>
        fetch(`${at}/send`, { method: 'POST', body }).then((r) => r.status);
      expect(phone.connected).toBe(false);
      expect(await post(sealPhoneMessage(key, 1, { t: 'hello' })!)).toBe(204);
      expect([phone.connected, changed, took]).toEqual([true, 1, []]);
      const text = sealPhoneMessage(key, 2, { t: 'text', v: 'films tonight' })!;
      expect(await post(text)).toBe(204);
      expect(await post(text)).toBe(403);
      expect(await post(sealPhoneMessage(newPhoneKey(), 3, { t: 'key', v: 'ok' })!)).toBe(403);
      expect(await post('junk')).toBe(403);
      expect(await post(sealPhoneMessage(key, 3, { t: 'key', v: 'ok' })!)).toBe(204);
      expect(took).toEqual([
        { t: 'text', v: 'films tonight' },
        { t: 'key', v: 'ok' },
      ]);
    } finally {
      phone.stop();
    }
    expect([phone.on, phone.url]).toEqual([false, null]);
  });
  it('takes messages from two phones in turn', async () => {
    const took: PhoneMessage[] = [];
    const phone = new PhoneTyping(
      script,
      (m) => took.push(m),
      () => undefined,
    );
    await phone.start('127.0.0.1');
    try {
      const url = new URL(phone.url!);
      const post = (n: number, who: string): Promise<number> =>
        fetch(`${url.origin}/send`, {
          method: 'POST',
          body: sealPhoneMessage(url.hash.slice(1), n, { t: 'key', v: 'down' }, who)!,
        }).then((r) => r.status);
      const now = Date.now() * 1000;
      expect([
        await post(now, 'first'),
        // Opened a minute later, so its numbers are far above the first one's.
        await post(now + 60_000_000, 'second'),
        await post(now + 1, 'first'),
        await post(now + 1, 'first'),
      ]).toEqual([204, 204, 204, 403]);
      expect(took).toHaveLength(3);
    } finally {
      phone.stop();
    }
  });
  it('stays on while the machine keeps its address, and is one start when asked for twice', async () => {
    const phone = new PhoneTyping(
      script,
      () => undefined,
      () => undefined,
    );
    expect(await Promise.all([phone.start('127.0.0.1'), phone.start('127.0.0.1')])).toEqual([true, true]);
    try {
      const before = phone.url;
      await phone.start('127.0.0.1');
      expect(phone.url).toBe(before);
      // The network changed since: it is started again where the machine now is, with a code of its own.
      (phone as unknown as { address: string }).address = '192.0.2.77';
      expect(await phone.start('127.0.0.1')).toBe(true);
      expect(phone.url).toMatch(/^http:\/\/127\.0\.0\.1:/);
      expect(phone.url).not.toBe(before);
    } finally {
      phone.stop();
    }
  });
});
