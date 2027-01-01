# 2026-12-24: when something of the browser's own goes wrong, it says so and carries on

Chosen by Andrew for fixing ("Fix them all"). How each is done is **the
agent's choice (assumption)**.

| What | Now |
|---|---|
| A settings file that cannot be read | Set aside beside its place as `<name>.broken` (up to nine), said once on screen, and the browser starts with its standard settings. For config, Home, sites, web apps and kept passwords. History is not set aside, for privacy, and clearing what a file holds deletes what was set aside too |
| Kept passwords | Written whole to a new file that then takes the old one's place. If that fails, the old one stays and the person is told it was not kept |
| Phones | Several may type at once, each with its own key and its own count of messages. One is not shut out when another opens the page. The address shown is the one the system would use to reach out, found by asking it for a route; nothing is sent |
| Looking for a new version | Only a look that read the list counts as one, so a failed look is tried again and not left for a day. Settings says why a version found is not installed |
| The AppImage to update or start | The file named by the `APPIMAGE` variable counts only when this copy runs from that image. A program started from another AppImage inherits its variables ([AppImage: environment variables](https://docs.appimage.org/packaging-guide/environment-variables.html)) |
| A profile part that cannot be read | In a reviewed profile only that part is left out. **One exception:** an unreadable purchase guard still refuses the whole profile, because rule 11 must not get weaker unseen |
| Site icons | Drawn on the browser's own screens only when the picture's own header is of a known kind and says at most 2048 pixels a side |
| The browser's own screens | Loaded again when their process ends, after 0.2 seconds, then twice as long each time up to 30 |
| Folders on Windows | The folder chooser offers the drives C to Z that are there, and a full path is judged by the system it is on |
