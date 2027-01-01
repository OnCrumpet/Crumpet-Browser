# 2026-12-24: the Android version gone over: pages, questions, the home network, what is fetched

A review found these on Android; Andrew asked for all of it to be fixed.
The shapes are **the agent's choices (assumptions)**. What was tried is in
STATUS, 2026-12-24: the code has not run yet.

| Choice | Reason |
|---|---|
| A page is always left when the person asks; its own "leave this page?" is not shown | A page could otherwise hold the person, or stand in front while they think they are elsewhere: Android shows no address bar |
| What a page asks is put in Android's own dialogs, and only while the page is in front | They work with a remote, a controller and a finger, and their fields use the system's keyboard, since Crumpet Browser's is drawn by the layer in a page. From a page's second message on, a button stops them; the Menu key still opens the menu |
| A server's name and password are not kept; asked for by something another site put in the page, they are refused | Hard rule 10; it would look like the page's own question |
| The engine's safe browsing and tracker lists are not fetched and its connection tests are off, by the engine's own settings. Mozilla's list of withdrawn certificates and its other safety lists stay, disclosed in About and PRIVACY.md, and cannot be turned off | Hard rule 12. This is one more background request that cannot be turned off, besides the desktop's; without it a withdrawn certificate would pass for a good one. A switch can come with Settings |
| `ACCESS_LOCAL_NETWORK` is declared, and that one request of the engine's is passed on to Android's own question. Every other permission is still refused (2026-12-20) | From Android 17 a router, a media server or a disk at home cannot be reached without it. Android asks once for the app, not for each site |
| Behind Home and with the app away the page is inactive, its media suspended. What the engine knows to be playing is paused and waits for the person; anything else goes on when the page is back | The decision that a site behind Home is silent and still. The engine's pause is used, or the layer's key, never both: the key would start the video again |
| After Android ends the app, the page comes back with its history from the engine's own record, up to 100,000 letters of it, else by its address. A page ended for its memory is loaded when it is next in front | More than that risks Android's limit on what an app hands it, which ends the app |
| A page that ends the engine twice within a minute is not opened again by itself | It would go on without end |
| Real pop-up windows are not built: one with an address opens in place, an empty one gives a notice | A separate, larger job |
