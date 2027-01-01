import { describe, expect, it } from 'vitest';
import {
  cookieOnSites,
  fitsAddress,
  fitsOwnPage,
  fitsWildcards,
  mayRedirectRequest,
  onSites,
  readSitePattern,
  type SitePattern,
} from '../src/shared/extension-sites';

const sites = (...patterns: string[]): SitePattern[] => patterns.map(readSitePattern).filter((p) => p !== null);
const on = (pattern: string, url: string): boolean => onSites(sites(pattern), url);

describe("an extension's own pages", () => {
  const id = 'a'.repeat(32);
  const page = `chrome-extension://${id}/panel.html`;
  it('are found by address, with or without the part after the #', () => {
    expect(fitsOwnPage(id, page, page)).toBe(true);
    expect(fitsOwnPage(id, [`chrome-extension://${id}/*`], `${page}?x#y`)).toBe(true);
    expect(fitsOwnPage(id, page, `${page}#y`)).toBe(true);
    expect(fitsOwnPage(id, page, `${page}?x`)).toBe(false);
  });
  it('and nothing else is: not a site, nor the page of another', () => {
    const other = `chrome-extension://${'b'.repeat(32)}/panel.html`;
    expect(fitsOwnPage(id, other, other)).toBe(false);
    expect(fitsOwnPage(id, 'chrome-extension://*/*', page)).toBe(false);
    expect(fitsOwnPage(id, '<all_urls>', page)).toBe(false);
    expect(fitsOwnPage(id, `${page}*`, 'https://a.example/')).toBe(false);
    expect(fitsOwnPage('', 'chrome-extension:///*', 'chrome-extension:///x')).toBe(false);
  });
});

describe('the sites an extension asked for', () => {
  it('are told by scheme and host', () => {
    expect(on('https://a.example/*', 'https://a.example/any/page?x=1#y')).toBe(true);
    for (const url of [
      'http://a.example/',
      'https://www.a.example/',
      'https://b.example/',
      'https://a.example.b.example/',
      'https://xa.example/',
      'https://a.example@b.example/',
    ])
      expect(on('https://a.example/*', url), url).toBe(false);
    expect(on('HTTPS://A.Example/*', 'https://a.example/')).toBe(true);
    expect(on('https://a.example/*', 'https://a.example./')).toBe(true);
  });
  it('take in the names under a host only when written so', () => {
    for (const url of ['https://a.example/', 'https://x.a.example/', 'https://y.x.a.example/'])
      expect(on('https://*.a.example/*', url), url).toBe(true);
    for (const url of ['https://xa.example/', 'https://example/', 'https://a.example.b.example/'])
      expect(on('https://*.a.example/*', url), url).toBe(false);
  });
  it('are http and https both for a scheme of *', () => {
    expect(on('*://a.example/*', 'http://a.example/')).toBe(true);
    expect(on('*://a.example/*', 'https://a.example/')).toBe(true);
    expect(on('*://a.example/*', 'file:///a.example/')).toBe(false);
  });
  it("count a site's sockets as the site's", () => {
    expect(on('https://a.example/*', 'wss://a.example/live')).toBe(true);
    expect(on('https://a.example/*', 'ws://a.example/live')).toBe(false);
    expect(on('<all_urls>', 'wss://b.example/')).toBe(true);
  });
  it('are on any port, unless one is written', () => {
    expect(on('http://a.example/*', 'http://a.example:8080/')).toBe(true);
    expect(on('http://a.example:*/*', 'http://a.example:8080/')).toBe(true);
    expect(on('http://a.example:8080/*', 'http://a.example:8080/')).toBe(true);
    expect(on('http://a.example:8080/*', 'http://a.example:8081/')).toBe(false);
    expect(on('https://a.example:443/*', 'https://a.example/')).toBe(true);
    expect(on('http://127.0.0.1/*', 'http://127.0.0.1:5000/')).toBe(true);
    expect(on('http://[::1]/*', 'http://[::1]:5000/')).toBe(true);
  });
  it('are whole sites: the path is not looked at', () => {
    expect(on('https://a.example/only/here/*', 'https://a.example/elsewhere')).toBe(true);
  });
  it('are every website for "every site", and nothing that is not one', () => {
    for (const all of ['<all_urls>', '*://*/*']) {
      expect(on(all, 'http://a.example/')).toBe(true);
      expect(on(all, 'https://b.example:1/')).toBe(true);
      for (const url of ['about:blank', 'file:///etc/passwd', 'chrome-extension://x/', 'data:text/html,x', '', null])
        expect(onSites(sites(all), url), String(url)).toBe(false);
    }
  });
  it('are none for a pattern that is not well formed', () => {
    for (const bad of [
      'https://a.example',
      'a.example',
      'https://*a.example/*',
      'https://a.*.example/*',
      'https://a.*/*',
      'file:///*',
      'ftp://a.example/*',
      'https:///*',
      'https://user@a.example/*',
      '*',
      '',
      5,
      null,
    ])
      expect(readSitePattern(bad), String(bad)).toBeNull();
    expect(onSites([], 'https://a.example/')).toBe(false);
  });
});

describe('looking for a tab by address', () => {
  it('goes by the path as well', () => {
    expect(fitsAddress('https://a.example/foo*bar', 'https://a.example/foo/x/bar')).toBe(true);
    expect(fitsAddress('https://a.example/foo*', 'https://a.example/x')).toBe(false);
    expect(fitsAddress(['https://b.example/*', 'https://a.example/x?q=*'], 'https://a.example/x?q=1#z')).toBe(true);
    expect(fitsAddress('https://a.example/', 'https://a.example/x')).toBe(false);
    expect(fitsAddress(['nonsense', 5], 'https://a.example/x')).toBe(false);
  });
  it('fits wildcards, quickly however many there are', () => {
    expect(fitsWildcards('Page of b*', 'Page of bank')).toBe(true);
    expect(fitsWildcards('ab*ba', 'aba')).toBe(false);
    expect(fitsWildcards('*b*', 'abc')).toBe(true);
    expect(fitsWildcards('a.c', 'abc')).toBe(false);
    const before = Date.now();
    expect(fitsWildcards(`${'a*'.repeat(200)}b`, 'a'.repeat(20_000))).toBe(false);
    expect(Date.now() - before).toBeLessThan(1000);
  });
});

describe('a cookie', () => {
  const mine = sites('https://a.example/*');
  it('is of the site its own domain names', () => {
    expect(cookieOnSites(mine, { domain: 'a.example', secure: true })).toBe(true);
    expect(cookieOnSites(mine, { domain: '.a.example', secure: true })).toBe(true);
    expect(cookieOnSites(mine, { domain: 'bank.example', secure: true })).toBe(false);
    expect(cookieOnSites(sites('https://www.a.example/*'), { domain: '.a.example', secure: true })).toBe(false);
    for (const none of [null, {}, { domain: '' }, { domain: 5 }]) expect(cookieOnSites(mine, none)).toBe(false);
  });
  it('has no port', () => {
    expect(cookieOnSites(sites('http://a.example:8080/*'), { domain: 'a.example' })).toBe(true);
  });
  it('sent over http and https alike counts for either', () => {
    expect(cookieOnSites(mine, { domain: 'a.example', secure: false })).toBe(true);
    expect(cookieOnSites(sites('http://a.example/*'), { domain: 'a.example', secure: false })).toBe(true);
    expect(cookieOnSites(sites('http://a.example/*'), { domain: 'a.example', secure: true })).toBe(false);
  });
});

describe('sending a request elsewhere by a rule', () => {
  const id = 'abcdefghijklmnopabcdefghijklmnop';
  const mine = sites('https://a.example/*', 'https://cdn.example/*');
  const may = (url: string, type: string, asker: string | null, from = mine): boolean =>
    mayRedirectRequest(from, id, { url, type }, asker);
  it('needs the site the request is to and the site that asks', () => {
    expect(may('https://cdn.example/x.js', 'script', 'https://a.example')).toBe(true);
    expect(may('https://bank.example/app.js', 'script', 'https://a.example')).toBe(false);
    expect(may('https://cdn.example/x.js', 'script', 'https://bank.example')).toBe(false);
    expect(may('https://bank.example/app.js', 'script', 'https://bank.example')).toBe(false);
  });
  it('goes by the address alone for a page, a frame, and a document of no site', () => {
    for (const type of ['main_frame', 'sub_frame']) {
      expect(may('https://a.example/', type, 'https://bank.example')).toBe(true);
      expect(may('https://bank.example/login', type, 'https://a.example')).toBe(false);
    }
    expect(may('https://a.example/x.js', 'script', 'null')).toBe(true);
  });
  it("is allowed from the extension's own pages, and not from another's", () => {
    expect(may('https://a.example/x', 'xmlhttprequest', `chrome-extension://${id}`)).toBe(true);
    expect(may('https://a.example/x', 'xmlhttprequest', `chrome-extension://${'p'.repeat(32)}`)).toBe(false);
  });
  it('with nobody known to ask, is only for an extension that asked for every site', () => {
    expect(may('https://a.example/x.js', 'script', null)).toBe(false);
    expect(may('https://a.example/x.js', 'script', null, sites('<all_urls>'))).toBe(true);
    expect(may('https://a.example/x.js', 'script', null, sites('http://*/*', 'https://*/*'))).toBe(true);
    expect(may('https://a.example/x.js', 'script', null, sites('https://*/*'))).toBe(false);
  });
});
