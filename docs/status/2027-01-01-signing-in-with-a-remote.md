# 2027-01-01: signing in for another program, with a remote

Why, and what was chosen: [the decision](../decisions/2027-01-01-signing-in-with-a-remote.md).

- The arrows stop at a "Verify you are human" box, and OK brings the pointer to its tick box.
- Links with a script and no address can be reached where they show the hand cursor.
- At a sign-in that another program asked for, the code for typing from a phone comes up
  by itself, and listening for a phone ends with that sign-in. A switch in
  Settings, "Privacy and site data", turns that off.

**Verified** on Linux with invented pages: unit tests, and end-to-end scenarios ("a box that
asks whether a person is there", "a sign-in for another program offers the phone", "the phone
offered at a sign-in…").

**Not verified:** a game shop's own page with this change; whether the real box stands in the
page as the invented one does (its frame was seen in a closed shadow root, and the field for
its answer is from its maker's documentation); a real phone; a real account; Windows, where
listening may bring up the firewall's question; Android, whose layer has changed with this.
