# Gotchas — mistakes already paid for

Read before every push. An entry is one or two sentences: the rule, and where it was paid for.

- A session's `idle` does not mean that it has finished: a session was read as `idle` in its file while the Claude app had shown it at work about a minute before (the trials of 30 December 2026).
- A transcript can pass 200 MB: read its end, never the whole file (same trials).
- The gates never run semantic-release, so a green PR that updates it proves nothing: Dependabot's update to 26 was green, and would have stopped every release, since 26 does not start on Node 24 (PR 5, 31 December 2026).
