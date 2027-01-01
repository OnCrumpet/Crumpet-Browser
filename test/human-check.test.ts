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
  it('has its tick box at its left, in the middle of its height', () => {
    expect(tickPlace({ left: 100, top: 200, width: 300, height: 65 })).toEqual({ x: 130, y: 232.5 });
    expect(tickPlace({ left: 0, top: 0, width: 40, height: 60 })).toEqual({ x: 20, y: 30 });
  });
});
