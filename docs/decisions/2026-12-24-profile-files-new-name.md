# 2026-12-24: profile files carry the new name

The agent's choice (an assumption). A profile saved to a file is now named
`*.crumpet-profile.json`. On 2026-12-10 `.longboard-profile.json` was kept as
a name nobody sees; but it is seen: a notice says it when no file is found,
and it is what stands on the stick. Files with the old name are still taken
in. The other way does not work: a copy of 0.5.3 or older does not find a
file saved by a newer one, unless it is renamed. The key inside the file
(`"longboard": 1`) and the other names listed that day stay.
