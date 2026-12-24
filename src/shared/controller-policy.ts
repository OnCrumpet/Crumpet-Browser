// A site can switch features of the browser off for its pages, in a header
// it sends with them. Many send a long ready-made list that names game
// controllers too, and a page under it is never told of one: someone with
// only a controller could do nothing there, not even open the menu. So that
// one word is taken out of what the site says, and everything else it says is
// left exactly as it came (DECISIONS, 2026-12-24). Pure; main/controllers.ts
// applies it.

/** Splits at `mark`, not inside quotes or brackets. */
function split(text: string, mark: string): string[] {
  const parts = [''];
  let quoted = false;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted && c === '\\') {
      parts[parts.length - 1] += c + (text[++i] ?? '');
      continue;
    }
    if (c === '"') quoted = !quoted;
    else if (!quoted && c === '(') depth += 1;
    else if (!quoted && c === ')') depth = Math.max(0, depth - 1);
    if (c === mark && !quoted && depth === 0) parts.push('');
    else parts[parts.length - 1] += c;
  }
  return parts;
}

/** One value of the header without its word on controllers; '' when it said nothing else. */
function without(value: string, marks: readonly string[], names: RegExp): string {
  const [mark, ...inner] = marks;
  if (mark === undefined) return names.test(value.trim()) ? '' : value;
  return split(value, mark)
    .map((part) => without(part, inner, names))
    .filter((part) => part.trim() !== '')
    .join(mark)
    .trim();
}

/** `gamepad=()`, in the header as it is now: entries parted by commas. */
const NOW = { marks: [','], names: /^gamepad\s*(=|;|$)/ };
/** `gamepad 'none'`, in the older one: entries parted by semicolons, whole lists by commas. */
const OLDER = { marks: [',', ';'], names: /^gamepad(\s|$)/i };

/**
 * A page's headers without a word on game controllers, or null when they had
 * none and can be left alone.
 */
export function withControllers(headers: Readonly<Record<string, string[]>>): Record<string, string[]> | null {
  let changed = false;
  const out: Record<string, string[]> = {};
  for (const [name, values] of Object.entries(headers)) {
    const which = { 'permissions-policy': NOW, 'feature-policy': OLDER }[name.toLowerCase()];
    if (!which || !values.some((v) => /gamepad/i.test(v))) {
      out[name] = values;
      continue;
    }
    const kept = values.map((v) => (/gamepad/i.test(v) ? without(v, which.marks, which.names) : v));
    if (kept.every((v, i) => v === values[i])) {
      out[name] = values;
      continue;
    }
    changed = true;
    const said = kept.filter((v) => v !== '');
    if (said.length) out[name] = said;
  }
  return changed ? out : null;
}
