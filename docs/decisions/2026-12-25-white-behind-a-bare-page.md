# 2026-12-25: white behind a page with no background

A page that sets no colours was black words on black: every other browser gives
it a white ground, while the view here is black, so that a dark site does not
flash white as it arrives.

- **White is put behind a page once it has drawn something and neither its root
  nor its body has a background.** Before that, and for the next page, black.
- **Not for a site shown as an app for TVs** (`view.device: "tv"`), which is
  made for a screen that is black behind it.
- A page that only says it can be dark (`color-scheme`) is given its dark ground
  by the engine, over the white.
