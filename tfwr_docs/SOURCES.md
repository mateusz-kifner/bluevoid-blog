# About these docs

This folder contains the **official in-game documentation** of *The Farmer Was Replaced*
(English), extracted from the game installation by a third party and mirrored at
<https://github.com/ChristopheCVB/TheFarmerWasReplacedDocs> (snapshot taken 2026-12-06,
game build Unity 6000.0.43f1).

The documentation text belongs to the game's author, Timon Herzog / Metaroot
(<https://www.metaroot.ch/press-kit/the-farmer-was-replaced>). It is kept here for
offline reference while working on the TFWR clone in this repo.

## Layout

- `README.md` — documentation index (links into every section)
- `guides/` — tutorial and unlock guides (getting started, first program, loops, functions,
  mazes, polyculture, dinosaurs, …)
- `code/` — code reference for every language function, operator and keyword
- `unlocks/` — tech tree entries with stored costs
- `objects/`, `grounds/`, `items/`, `hats/` — gameplay records (entities, ground types,
  items, hats) with base values
- `leaderboards/` — leaderboard definitions
- `reference/` — supplementary templates and known extraction gaps
- `tools/` — exporter maintenance scripts and validation data
- `assets/` — a few static screenshots; the GIF example animations were intentionally
  **not** copied (~30 MB), so links ending in `.gif` here do not resolve

## Notes for agents

- Prefer `code/index.md` and the matching `code/<function>.md` page when you need the
  exact signature or behaviour of a game function.
- `reference/gaps.md` lists entries whose descriptions are missing in the source text.
- The docs describe the original game; this repo's engine (`public/tfwr_engine/`) is an
  independent reimplementation and may differ in details. When in doubt, the engine
  source is authoritative for *this* project, the docs for game semantics.