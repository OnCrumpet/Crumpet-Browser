# 2026-12-24: what an extension does to the browser itself, and what a page may cost

From the review of the same day; Andrew: "Fix them all". The shapes are **the
agent's choices (assumptions)** unless a source is given.

| What | Now | Why |
|---|---|---|
| Where an extension waits for the answer | Unpacked in `Extensions-waiting`, beside `Extensions`, and moved in after the yes. The waiting folder is emptied at every start | All in `Extensions` is loaded at the start, so what is not agreed to, a held update included, must not be there however the browser ends |
| A listener left in a tab | What a page asked to hear stops when its view shows another page | The library keeps a listener by view, not by page |
| An extension closes its window | Its own panel shuts, and nothing else | The library knows one window, the whole browser's |
| An extension closes a tab | The tab closes, as by the person. The only tab stays, behind Home | The library only forgot it |
| An extension opens its panel (`action.openPopup`) | The panel beside the page, over a website with nothing of the browser's in front; not while starting. A panel is always a page of the extension's own | The library opened a window of its own that a remote cannot reach and no check of addresses looked at |
| Its settings page (`openOptionsPage`) | Not in the first 20 seconds, like any page it opens by itself (2026-12-03) | It is one |
| Messages with desktop programs | Read and written here (`shared/native-messages.ts`), one message up to 1 MB. The library still finds and starts the program. A line to a program ends with the page that opened it | [Native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) gives the format and the limit |
| An error nobody caught in the shell | Written to the log, and the browser goes on | The engine goes on too, but behind an error box that a remote cannot press |
| Updates held back | Permissions and sites are compared themselves, not the question's sentences. What has no sentence is named as the manifest names it. Not held for: `storage`, `unlimitedStorage`, `alarms`, `idle`, `power`, `contextMenus`, `notifications`, `offscreen`, `sidePanel`, `scripting`. An update that names fewer sites is no longer held | Four sites and one word for several permissions hid differences. The list is of those that tell an extension nothing about the person; [Chrome's list](https://developer.chrome.com/docs/extensions/reference/permissions-list) names no warning for them but `notifications` |
| Long addresses | Only the first 1,024 characters are held against filter lists and extensions' rules, and an extension's short patterns are matched without expressions | The time grew with the cube of the length, on the thread that hears the remote (EasyList, an address made to be slow: 22 ms at 2,048, 3 ms at 1,024). A rule that needs what comes later in an address no longer matches: accepted |
| "Why" in the harmful-site lists | `reason=` is taken out before a list is read; lines with other words the engine does not know are still left out | Those narrow a line: without them it would warn of sites it does not mean |
| An extension's own pages | Reached from its own pages, its button and Settings; not from a website or another extension. A page the engine refuses is not tried again | The shell's own loads skip the engine's check |
