// Typing on Android, for the layer on a website and on Crumpet Browser's own screens.
/**
 * Text from the on-screen keyboard, typed into the field with the cursor as
 * the desktop's shell types it (insertText): the field's own input events,
 * and no key presses. Through the engine's keyboard channel each letter
 * arrived as a key press as well, which the layer took for a real keyboard
 * and put its own keyboard away after one letter (seen 2026-12-20).
 */
export function typeInto(doc: Document, text: string): void {
  doc.execCommand('insertText', false, text);
}

