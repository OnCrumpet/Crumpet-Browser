# 2027-01-02: Widevine is downloaded only after a yes

Andrew, 2027-01-02, to a plan with this wording and these three answers: "go
ahead with that widevine plan." The aim, in Andrew's words: "is there a way to
phrase it to protect us more legally, like the user themselves is downloading it
themselves rather then us supplying it?" First proposed on 2026-12-24.

**Why.** Until now the engine fetched Widevine from Google at the first start,
without a word: the one request that could not be turned off. Google's notice
(https://github.com/chromium/chromium/blob/main/third_party/widevine/LICENSE)
allows no use or distribution "without a separate license agreement". castLabs
advises having it installed from Google, since hosting or bundling it "has legal
implications" (https://github.com/castlabs/electron-releases/issues/198).

**What the question may not claim.** That asking changes what the licence allows:
no source says so. That the person agrees to particular terms: Brave's own
question says "you'll agree to Google's terms of use" and points to Google's
general terms, but nothing of Google's was found that says those cover Widevine.
So ours says only that Google's own terms apply to it.

**Measured** (castLabs Electron 45.5.0, Linux, 2026-12-24):

- The engine registers the component about 0.05 s after it is ready and
  fetches it by itself, also when nobody calls `components.whenReady()`.
- `components.updatesEnabled = false`, set as soon as the app is ready, stops
  the download. Turned on again in the same run, the component stays "not
  installed": a yes needs a new start. castLabs' documentation says the same.
- With the component already there, that switch stops updating but the
  component still loads and works, though its status says "not-installed".
- `app.relaunch()` on Linux: the new copy inherits `CHROME_DESKTOP`, which the
  engine put in its own environment, and ends at once ("GPU process isn't
  usable"). Without that variable it starts. With `execPath` given and no
  `args`, it is started with none.

**Measured** (2027-01-02):

- The engine writes that switch to disk only seconds after it is changed. A
  browser killed at the question came back without it and took itself for a copy
  from before the question: the download would have begun with nobody asked. So
  "ask" is now kept in `config.json` before the question is on screen.
- With that switch alone the engine downloads nothing, but at each start it still
  tells Google's update service that the component is not wanted
  ("updatedisabled"). With Chromium's own `--disable-component-update` it says
  nothing at all, and a copy already there goes on playing. So that is set
  too, for every start that is known beforehand not to have a yes.
- After a yes the file itself comes from Google's servers and nobody else's:
  `update.googleapis.com` names it, and `edgedl.me.gvt1.com` or `dl.google.com`
  hands it out.

**Choices** (the agent's; assumptions until Andrew says otherwise, but for the
wording and the three answers):

| Question | Choice | Why |
|---|---|---|
| When to ask | At the first start, before a site asked for is opened | Later would mean watching pages for the moment they ask for protected playback, and the shell keeps its hands off that interface (rule 2) |
| Where the highlight starts | On "Install from Google", unlike every other question | No page can time this one, and a quick OK on "No thanks" would quietly stop films from playing |
| "Not now", and Back | The next start asks again | As for the other questions |
| "No thanks" | Kept. Browsing works; Settings, under Privacy and site data, changes it | |
| "Install from Google" | Crumpet Browser closes and opens again by itself, with the same site. In a Flatpak it says to do so by hand | A Flatpak's sandbox ends with the program [not tried in one] |
| Copies from before this | Not asked: they go on as they were | A question there would stop films that play today until it is answered |
| Switched off in Settings once it is there | Updates stop at once; the copy stays and still plays. Settings says so | Removing it means the shell handling the component's files, which the rule check refuses |
| Something else opened while the question is up | It is "Not now", and the site the first start was for is not opened over it | The last thing asked for wins |
| A yes that cannot be written down | Crumpet Browser says so and stays open | Starting again would only ask again, for ever |
| Started only to add a web app | Nothing fetched; the question waits for the first real start | Crumpet Market may do that before the browser was ever opened |
| Windows, with a new version waiting to be installed | The new start installs it, not the closing one | They would run at the same time |
| Started only to hand something back to another program | Not asked in that run | The program is waiting |

From castLabs' version 46 nothing is fetched until the app asks for it
(https://github.com/castlabs/electron-releases/blob/master/docs/api/components.md),
and the new start may then not be needed [not tried: on 2027-01-02 there were
only alpha versions of 46].
