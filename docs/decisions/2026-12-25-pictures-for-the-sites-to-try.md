# 2026-12-25: pictures for the sites to try, once asked for

Crumpet OS had an audience of AIs, each given a kind of person to be, use
Crumpet Browser on a TV. One, a child who cannot read yet, could not choose
among the sites to try: each tile showed a letter.

- **The tiles still show letters as shipped** (the agent's choice). Fetching a
  picture tells the site that this address exists, and on 2026-12-24 it was
  decided that nothing is asked of a site before it is opened.
- **One press asks for them.** Home has "Show these sites' pictures" under the
  row, with what the sites then see. Settings, under Privacy, has the same as a
  switch, and the text on background requests names it (Hard rule 12). Behind
  the PIN, as every setting is.
- **How it is asked:** each site's start page and then its icon, one after
  another, without cookies, in a session kept in memory, once a week. Only the
  links to icons are looked for in the page; nothing in it is run. The pictures
  are kept on this machine and go when the switch is turned off (Hard rule 6).
- **When none comes, it is said**, and they are asked again at the next start.

To undo: turn the switch off, or make it start on, which is
`core.config.starterIcons !== false` in `browser/icons.ts` with the button gone.
