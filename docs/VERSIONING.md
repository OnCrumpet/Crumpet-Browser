# Versions of profiles and of Crumpet Browser

Reviewed profiles come from the catalogue
([OnCrumpet/Crumpet-Browser-Profiles](https://github.com/OnCrumpet/Crumpet-Browser-Profiles)),
which every copy of Crumpet Browser reads at most once a day. Not every copy
is the newest: the tar.gz and the Flatpak do not update themselves, and a
person may simply not have updated. This page says how one catalogue serves
every version at once, what a copy does with a profile it cannot read, and
what the catalogue promises to which versions. Andrew approved the scheme on
2026-12-20 (DECISIONS, that day). The code is `src/shared/catalogue.ts`
(the index), `src/shared/ranges.ts` (version ranges), `src/shared/profile.ts`
(the tolerant reading) and `src/main/catalogue.ts` (the fetch).

## 1. Why

Up to 0.5.0 a copy refused a profile with anything it did not know, left it
out, and replaced its whole downloaded catalogue with what it had just
fetched. So publishing a profile that used something new (YouTube's
`player.seek: "preview"`, 2026-12-20) would have taken YouTube's profile,
and its TV interface with it, away from every copy of 0.4.4, and the index
had no way to say "this needs version X".

## 2. Two index files, one per format

| File | Format (`longboard-index`) | Read by | What it lists |
|---|---|---|---|
| `index.json` | 1 | 0.5.0 and earlier | Each site's `profile.json`, and nothing an older version cannot read. Its shape never changes |
| `index-v2.json` | 2 | 0.5.1 and later | Every profile file meant for a version from 0.5.1 on, each with the range of versions it is for |

A copy reads only the file of its own format (`DEFAULT_INDEX_URL`), so a
change of format never reaches a copy that cannot read it. The next change
of index format gets a file of its own, `index-v3.json`, read by the
version that introduces it, and the older files go on being published.

An entry of format 2:

```json
{ "id": "youtube-tv", "name": "YouTube on TV", "version": "1.3.0", "hosts": ["youtube.com"],
  "app": ">=0.5.1", "path": "profiles/youtube.com/profile-from-0.5.1.json", "sha256": "…" }
```

- `id`, `version`, `path`, `sha256` are required. `path` names a JSON file in
  one folder under `profiles/`, nothing else.
- `app` is the range of Crumpet Browser versions the entry is for. Without
  it, the entry is for every version. A range this version cannot read
  makes the entry not for it (never "for everyone").
- `name` is what Settings calls the site; `hosts` is for people reading the
  index. Any other key in an entry, or in the index, is ignored.

### Ranges

Written as npm writes them, in the small part of that syntax the catalogue
needs: comparisons `>=`, `>`, `<=`, `<`, `=` (or a bare version) on versions
of three numbers, joined by spaces (all must hold), and alternatives joined
by `||`. For example `>=0.5.1`, `>=0.5.1 <0.6.0`. Nothing else (`^`, `~`,
`x`, pre-release names) is read.

### Several versions of one profile

Entries with the same `id` may sit side by side, with ranges that do not
overlap. A copy takes, for each profile, the entry with the newest profile
`version` among those whose range includes its own version. In the profiles
repository the files sit in one folder: `profile.json`, and
`profile-from-0.6.0.json` for 0.6.0 and later, and so on; its index builder
works out the ranges from the names, so they cannot overlap.

## 3. The tolerant reader (0.5.1 and later)

- **A profile it cannot read is skipped alone, never the whole list.** A
  file that cannot be fetched, fails its checksum, is not JSON, or is
  refused, is named in the terminal and left out; the others are used.
- **The last good copy is kept.** When a profile is skipped, the copy of it
  from the last fetch, if there is one, stays in place. It is also kept when
  the index still lists the profile but only for later versions. A profile is
  removed only when the index no longer lists it at all (the maintainers
  withdrew it). When a profile could not be fetched, the next start looks
  again instead of waiting a day.
- **Unknown optional keys are ignored.** A reviewed profile from the
  catalogue is read tolerantly: an optional key this version does not know,
  or a value of one it cannot read, is left out, the terminal says which,
  and the rest of the profile is used. What is left out is never passed on:
  the profile is rebuilt from the keys this version knows.
- **A newer format number** (`"longboard": 2` for a version that reads 1)
  refuses that profile: the copy from before is kept, and Settings says that
  a newer version supports the site better.

The person's own profiles, imported ones and the profile editor are read
strictly as before: a key this version does not know refuses the file
(Hard rule 7), so a mistake is named rather than quietly ignored. So does
the profiles repository's check.

### Which keys are optional

| Required: a problem refuses the profile | Optional: a problem leaves that part out |
|---|---|
| `longboard`, `id`, `name`, `version`, `authors`, `licence` | `view` and every key in it |
| `match` and every key in it (`hosts`, `paths`), and no key it does not know | `focus` and every key in it, and each of `focus.groups` |
| `evidence` and every key in it (`outline`), and no key it does not know | `player` and every key in it, `text`, `dismiss` |
| `guard.purchase`, when it is there: leaving out what a scripted run must not press would weaken the guard unseen | Any other key in `guard` |
| `scripts` is refused in format 1, always | Any key outside `match` and `evidence` that this version does not know |

`match` and `evidence` are closed because ignoring a key in them would
change which pages the profile is for, or what shows it is real. A
`view.device` value this version does not know is left out like any other,
so the site is told what every site is told (Hard rule 3 is unchanged: the
words are fixed in `src/main/useragent.ts`, and a profile only chooses
between them).

### When the format number goes up

Only a change in meaning raises `longboard` from 1 to 2: a key or value whose
absence would make an older version do the wrong thing, not merely do less.
A new optional key that an older version can safely do without stays in
format 1. A version that meets a newer format skips that profile and keeps
the last good one (above). A new number is a recorded decision, as Hard rule
7 asks for a profile that could run script.

## 4. Support window, and the compatibility promise

**Supported:** the newest two minor versions (today 0.5 and 0.4). For each,
the profiles repository checks its newest release, and its last release
before a change in which index it reads: today 0.4.4, 0.5.0 and the current
`main`; 0.5.1 is added when it is tagged. The list is `releases.json` in the
profiles repository.

**The promise, exactly:**

1. Every supported release goes on receiving profile updates through the
   index it reads, and that index stays one it can read.
2. Nothing is published to an index in a form that a supported release
   reading it would refuse: every change to either index or any profile is
   checked with the real validator of each supported release, taken from
   its tag.
3. A release that leaves the window keeps what it has. Once no supported
   release reads an index file, the file is frozen: it is never written
   again and every profile file it names keeps its checksum, so copies that
   read it keep getting the same, readable list.
4. A copy on an older patch release of a supported minor version reads the
   same index as the newest; it is not checked separately. From 0.5.1 on, a
   profile such a copy cannot read is skipped alone, and it keeps the copy it
   had.

What is not promised: that an unsupported version gets a profile written
after it left the window, or that a profile that needs a newer version is
offered to an older one in a lesser form unless someone writes that lesser
form as a file of its own.

## 5. What Settings says

Settings, Profiles and apps: "A newer version of Crumpet Browser supports
this site better: <name>." (or "these sites", with their names) when, for a
site, the newest entry in `index-v2.json` is for later versions only, or its
file is in a later format. It is worked out at each fetch and kept beside
the catalogue as `newer.json`; it costs one range check per entry and no
request of its own.

## 6. Doing it in the profiles repository

The profiles repository's `VERSIONING.md` is the how-to: which file to edit,
when to add a `profile-from-<version>.json`, and how to run the release
check. In short:

- A change every supported release can read: edit `profile.json`.
- A change only newer versions can read: copy the newest file to
  `profile-from-<first version that reads it>.json` and change that. The
  older file stays as it is for the older versions.
- `npm run index`, `npm run check` and `npm run check:releases`.
