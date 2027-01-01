// The words on screen and their translations (src/shared/i18n.ts says how
// they are used).
//
//   node scripts/i18n.mjs            puts every new text into each table in
//                                    src/i18n/, empty, and takes out those no
//                                    longer in the code
//   node scripts/i18n.mjs --check    says what is missing or wrong, and fails
//
// A text is whatever stands in `l('…')`, `ln(n, '…', '…')` or `msg('…')`, and
// in `l("…")` in the Android app's Kotlin. It
// has to be written there in full: one put together from parts cannot be
// found here, nor translated.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const TABLES = join(root, 'src', 'i18n');
export const LANGUAGES = readdirSync(TABLES)
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
  .sort();

const sources = (dir, kind = '.ts') =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sources(join(dir, e.name), kind) : e.name.endsWith(kind) ? [join(dir, e.name)] : [],
  );

/** What the layer says on websites; only these go there. */
const inLayer = (file) => /^src\/(layer\/|preload\/|shared\/osk\.ts|shared\/pinyin)/.test(file);

/** Every text in the code: its English for one of a thing when it is counted, and whether the layer uses it. */
export async function gather() {
  const { default: ts } = await import('typescript');
  const texts = new Map();
  const wrong = [];
  for (const path of sources(join(root, 'src'))) {
    const file = relative(root, path).replace(/\\/g, '/');
    if (file === 'src/shared/i18n.ts') continue;
    const src = ts.createSourceFile(file, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
    const say = (node, one) => {
      const literal = (n) => (n && ts.isStringLiteralLike(n) ? n.text : null);
      const text = literal(node);
      if (text === null) return false;
      const had = texts.get(text) ?? { one: null, layer: false, app: false, files: new Set() };
      had.one ??= literal(one);
      had.layer ||= inLayer(file);
      had.files.add(file);
      texts.set(text, had);
      return true;
    };
    const walk = (node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const name = node.expression.text;
        const at = () => `${file}:${src.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
        const [first, second, third] = node.arguments;
        if (name === 'l' || name === 'msg') {
          const inTwo = first && ts.isTemplateExpression(first);
          if (!say(first) && inTwo) wrong.push(`${at()}: a text put together from parts cannot be translated`);
        } else if (name === 'ln' && !say(third, second)) wrong.push(`${at()}: a counted text must be written out`);
      }
      ts.forEachChild(node, walk);
    };
    walk(src);
  }
  // The Android app's own (android/.../Words.kt), written the same way: `l("...")`, the whole text in one.
  for (const path of sources(join(root, 'android', 'app', 'src', 'main'), '.kt')) {
    const file = relative(root, path).replace(/\\/g, '/');
    if (file.endsWith('/Words.kt')) continue;
    for (const [, quoted, next] of readFileSync(path, 'utf8').matchAll(/\bl\(\s*("(?:[^"\\]|\\.)*")\s*(.)/g)) {
      const text = JSON.parse(quoted);
      if (next === '+' || /(^|[^\\])\$/.test(quoted)) {
        wrong.push(`${file}: a text put together from parts cannot be translated: ${text}`);
        continue;
      }
      const had = texts.get(text) ?? { one: null, layer: false, app: false, files: new Set() };
      had.app = true;
      had.files.add(file);
      texts.set(text, had);
    }
  }
  return { texts, wrong };
}

export const readTable = (language) => JSON.parse(readFileSync(join(TABLES, `${language}.json`), 'utf8'));

/** A table as the program takes it, without what is still empty; `only`: just what websites are given ('layer') or the Android app says ('app'). */
export function tableFor(language, texts, only) {
  const table = readTable(language);
  return Object.fromEntries(
    Object.entries(table).filter(
      ([text, said]) =>
        (typeof said === 'string' ? said : said.other) && texts.has(text) && (!only || texts.get(text)[only]),
    ),
  );
}

const gaps = (text) =>
  [...new Set(text.match(/\{\w+\}|\[\p{L}[^\]]*\]/gu) ?? [])].map((g) => (g[0] === '[' ? '[]' : g));
const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

function problems(language, table, texts) {
  const out = [];
  const forms = new Intl.PluralRules(language).resolvedOptions().pluralCategories;
  for (const [text, { one }] of texts) {
    const said = table[text];
    if (said === undefined || said === '') out.push(`no translation: ${text}`);
    else if (one === null) {
      if (typeof said !== 'string') out.push(`not a counted text: ${text}`);
      else if (!same(gaps(text), gaps(said))) out.push(`other gaps than the English: ${said}`);
    } else if (typeof said === 'string') out.push(`needs its forms (${forms.join(', ')}): ${text}`);
    else {
      for (const form of forms) if (!said[form]) out.push(`no form for "${form}": ${text}`);
      // A form for exactly one or two may leave the number out: the word says it.
      for (const [form, words] of Object.entries(said))
        if (
          !same(
            gaps(text).filter((g) => g !== '{n}'),
            gaps(words).filter((g) => g !== '{n}'),
          )
        )
          out.push(`other gaps than the English (${form}): ${words}`);
    }
  }
  for (const text of Object.keys(table)) if (!texts.has(text)) out.push(`no longer in the code: ${text}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { texts, wrong } = await gather();
  if (!process.argv.includes('--check')) {
    for (const language of LANGUAGES) {
      const had = readTable(language);
      const forms = new Intl.PluralRules(language).resolvedOptions().pluralCategories;
      const next = {};
      for (const text of [...texts.keys()].sort())
        next[text] = had[text] ?? (texts.get(text).one === null ? '' : Object.fromEntries(forms.map((f) => [f, ''])));
      writeFileSync(join(TABLES, `${language}.json`), `${JSON.stringify(next, null, 2)}\n`);
    }
  }
  const all = [
    ...wrong,
    ...LANGUAGES.flatMap((language) => problems(language, readTable(language), texts).map((p) => `${language}: ${p}`)),
  ];
  for (const line of all.slice(0, 60)) console.error(line);
  if (all.length > 60) console.error(`and ${all.length - 60} more`);
  console.log(`${texts.size} texts, ${LANGUAGES.length} languages beside English, ${all.length} problems`);
  if (all.length && process.argv.includes('--check')) process.exit(1);
}
