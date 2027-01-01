// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { humanCheckHas, humanChecks, isHumanCheck, tickPlace } from '../src/layer/spatial/human-check';

// jsdom has no layout engine, so each element's rectangle is read from data-rect="left,top,width,height".
beforeEach(() => {
  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    const [left = 0, top = 0, width = 0, height = 0] = (this.getAttribute('data-rect') ?? '').split(',').map(Number);
    return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
  };
});
const ANSWER = '<input type="hidden" name="cf-turnstile-response">';
const ids = (): string[] => humanChecks(document).map((el) => el.id);

describe('the box that asks whether a person is there', () => {
  it('is found by the field for its answer', () => {
    document.body.innerHTML = `<div id="holder" data-rect="0,0,300,65"><div id="box" data-rect="0,0,300,65">${ANSWER}</div></div>`;
    expect(ids()).toEqual(['box']);
    expect(isHumanCheck(document.getElementById('box')!)).toBe(true);
    expect(isHumanCheck(document.getElementById('holder')!)).toBe(false);
  });
  it('is the nearest thing around the field that takes room', () => {
    document.body.innerHTML = `<div id="box" data-rect="0,0,300,65"><div data-rect="0,0,0,0">${ANSWER}</div></div>`;
    expect(ids()).toEqual(['box']);
  });
  it('is not there while it asks nothing and takes no room, and the form around it is not taken for it', () => {
    document.body.innerHTML = `<form data-rect="0,0,500,600"><div data-rect="0,0,300,0">${ANSWER}</div></form>`;
    expect(ids()).toEqual([]);
  });
  it('has the cursor when what is around its frame does', () => {
    document.body.innerHTML = `<div id="box" data-rect="0,0,300,65"><div id="host">${ANSWER}</div></div><input id="email">`;
    expect(['box', 'host', 'email'].map((id) => humanCheckHas(document.getElementById(id)!))).toEqual([
      true,
      true,
      false,
    ]);
  });
  it('is not a row of a form that holds other controls, even a low one', () => {
    for (const other of ['<select id="c"></select>', '<button id="c"></button>', '<input id="c">', '<a id="c"></a>']) {
      document.body.innerHTML = `<form data-rect="0,0,420,110">${other}<div data-rect="0,0,300,0">${ANSWER}</div></form>`;
      expect(ids()).toEqual([]);
      expect(humanCheckHas(document.getElementById('c')!)).toBe(false);
    }
  });
  it('is found in a column of any width', () => {
    document.body.innerHTML = `<div id="box" data-rect="0,0,1200,65">${ANSWER}</div>`;
    expect(ids()).toEqual(['box']);
  });
  it('has its tick box at the left of where it is drawn, in the middle of its height', () => {
    const at = (rect: string, style = ''): { x: number; y: number } => {
      document.body.innerHTML = `<div id="box" style="${style}" data-rect="${rect}">${ANSWER}</div>`;
      return tickPlace(document.getElementById('box')!);
    };
    expect(at('100,200,300,65')).toEqual({ x: 130, y: 232.5 });
    expect(at('0,0,40,60')).toEqual({ x: 20, y: 30 });
    expect(at('100,0,900,60')).toEqual({ x: 130, y: 30 });
    expect(at('100,0,900,60', 'text-align: center')).toEqual({ x: 430, y: 30 });
    expect(at('100,0,900,60', 'display: flex; justify-content: center')).toEqual({ x: 430, y: 30 });
  });
});
