---
name: release
description: Release a new version of Crumpet Browser. Only when the maintainer asks for a release.
disable-model-invocation: true
argument-hint: "[version, like 0.7.1]"
---

# Release Crumpet Browser

Version asked for: `$ARGUMENTS`. Pushing the tag publishes, and a published release cannot
be changed. Stop and say so at the first step that fails. The pull request, its merge, the
tag and the Profiles pull request each need the maintainer's yes, unless already given for
this release.

1. **What is in it:** `git log --oneline v<last>..origin/main`. Another session may have
   begun the same release: look at the open pull requests first.
2. **One pull request with the version and words only:**
   - `npm version <X.Y.Z> --no-git-tag-version` (package.json and its lock file);
   - `docs/RELEASE-NOTES.md`: a part "New in X.Y.Z:" above the last one, one bold sentence
     a change, in words for somebody with a remote. It becomes the release's page;
   - `docs/STATUS.md`: the "Released" line, and whatever is no longer true. In the
     `docs/status/` files of this release, the version in the heading.
   - `npm run check`, then the end-to-end suite once, in parts side by side if the machine
     has room (`xvfb-run -a node test/e2e/run.mjs --part=1/6` and so on).
3. **Try the update before the tag**, on a virtual TV (Kinoite with Plasma Bigscreen): the
   new Flatpak over the released one keeps cookies, site data, apps and the PIN. Set a test
   cookie at least 40 seconds before closing: a younger one is lost in any version.
4. **Merge, then tag that commit of main** `vX.Y.Z` and push the tag. The Release workflow
   refuses a tag that is not on main or not package.json's version. A cloud session gets
   403 for pushing a tag: ask the maintainer how this one is to be pushed.
5. **Look at what was published:** twelve files (on Linux an AppImage, a Flatpak and a
   tar.gz, on Windows a setup and a zip, each for x64 and arm64; the build record;
   `SHA256SUMS.txt`), and Android's packages only once there is a signing key. Check the
   sums. Let the last version's AppImage update itself to this one.
6. **The profiles repository:** `releases.json` names the new version in place of the older
   patch release of the same minor version, and `VERSIONING.md` with it. Its checks need
   Node 24.
7. **Report** the link, what was tried, and what was not: a real TV and remote, signed in,
   Windows by hand.
