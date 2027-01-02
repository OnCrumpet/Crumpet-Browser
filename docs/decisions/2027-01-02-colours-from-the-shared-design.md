# 2027-01-02: Crumpet Browser's colours come from Crumpet's shared design

Andrew, 2027-01-02, chose to build one shared design file for all Crumpet apps, with Crumpet Browser and
Crumpet Remote first. It is `brand/design.tokens.json` in OnCrumpet/.github, and `brand/design.py` there writes
each app's copy.

- **Three copies here,** each between two marks: in `src/chrome/chrome.html` (as `--names`),
  `src/shared/colours.ts` (for what code draws) and Android's `colors.xml`. They hold values only. Nothing is
  fetched when Crumpet Browser is built or runs.
- **A copy changed by hand fails `test/brand.test.ts`,** by the checksum in its first mark. A colour is changed in
  OnCrumpet/.github, and arrives here as a pull request.
- **Why a copy and not a package:** a build needs no network for it, and no dependency is added.
- **Nothing changed its colour but the switch that is on.** It was still a green from before Sea salt, `#1ba896`,
  on which its white knob has 2.96 to 1. Now it is `#09848f`, as it already was on the highlighted row and as
  DESIGN.md section 11 says: 4.46 to 1.
- **Not there yet** [assumption: done once the open pull requests that change the same lines are in]: the phone's
  page (`src/shared/phone.ts`), the icon's drawing in `src/chrome/parts.ts`, Android's `ErrorPage.kt`, and the
  website. They still write their colours out.
