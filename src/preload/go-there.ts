// Opens what the page asked a new window for, in its place, as the page
// itself: the site that is opened then knows who sent the person there, and
// is given only the sign-in cookies a link from another site brings. An
// address the shell opened would count as one the person typed.
//
// The link and the form are made here, in the layer's own world. The link is
// never in the page; the form is for the moment it takes to send it.
import type { GoThere } from '../shared/site-windows';

/** One character for each byte, as the page's own form will write them again (accept-charset, below). */
const text = (bytes: string): string =>
  new TextDecoder('windows-1252').decode(Uint8Array.from(bytes, (c) => c.charCodeAt(0)));

export function goThere(doc: Document, go: GoThere): void {
  // Named, so that a page's <base target> is not what decides.
  const target = '_self';
  if (!go.form) {
    const link = doc.createElement('a');
    link.href = go.url;
    link.target = target;
    if (go.quiet) link.rel = 'noreferrer';
    link.click();
    return;
  }
  const form = doc.createElement('form');
  form.method = 'post';
  form.action = go.url;
  form.target = target;
  form.enctype = go.form.type;
  // Every byte has a character in this set, so what was sent is sent again unchanged, whatever set the page is in.
  form.acceptCharset = 'windows-1252';
  if (go.quiet) form.rel = 'noreferrer';
  for (const { name, value, file } of go.form.fields) {
    const field = doc.createElement(file ? 'input' : 'textarea');
    if (field instanceof HTMLInputElement) field.type = 'file';
    else field.value = text(value);
    field.name = text(name);
    form.append(field);
  }
  // A form has to be in a document to be sent; it is there for no longer than that.
  form.hidden = true;
  doc.documentElement.append(form);
  // Not `form.submit()`: a field may be called that.
  HTMLFormElement.prototype.submit.call(form);
  form.remove();
}
