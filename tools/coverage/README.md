# Coverage chart

`build.mjs` draws the platform coverage chart on the organization profile page:
`profile/assets/coverage/coverage-light.svg` and `coverage-dark.svg`.

## What it reads

The script reads the public docs page
[platforms/overview.mdx](https://raw.githubusercontent.com/SocialAPI-AI/docs/main/platforms/overview.mdx)
and parses the tables under `## Inbox`, `## Automations`, `## Publishing` and `## Analytics`.
It takes 13 platforms and 9 columns from them:

| Chart column | Docs section | Docs column |
|---|---|---|
| Publish | Publishing | Publish |
| Schedule | Publishing | Schedule |
| Comments | Inbox | Comments |
| Reply | Inbox | Reply |
| DMs | Inbox | DMs |
| Mentions | Inbox | Mentions |
| Reviews | Inbox | Reviews |
| Analytics | Analytics | Post insights |
| Automations | Automations | Comment trigger |

Each cell is drawn as a mark: Yes is a filled green dot, Partial a half-filled ring,
Conditional a ring, Beta a small dot labelled β, and No a faint dash.

## Run it

Node 22 or later, no install step:

```sh
node tools/coverage/build.mjs                         # fetch the live docs page
node tools/coverage/build.mjs --source overview.mdx   # read a local copy instead
node --test tools/coverage/build.test.mjs             # tests, on fixtures/overview.mdx
```

`--out <dir>` writes the two SVGs to another folder. The output has no date or time in it, so
running the script twice on the same input gives identical files.

## When it fails

The script exits non-zero, prints what is wrong and writes nothing when:

- one of the four sections, or the table under it, is missing
- one of the 13 platforms or 9 columns is missing from its table
- a cell in one of the four tables holds a value other than Yes, No, Partial, Conditional or Beta
- the docs page cannot be fetched

Both SVGs stay as they were. Update `ROWS` or `COLUMNS` in `build.mjs` when the docs table
changes shape on purpose.

## Weekly redraw

`.github/workflows/coverage.yml` runs the script every Monday at 06:17 UTC and on demand
(Actions, Coverage chart, Run workflow). It commits the SVGs to the default branch as
`github-actions[bot]` only when they changed. A failed build fails the run and commits nothing.

GitHub turns off scheduled workflows on a public repository after 60 days with no commit.
If the chart has not changed for that long, the schedule stops: turn it back on from the
Actions tab (Coverage chart, Enable workflow), then run it by hand to redraw the chart now.

## Files

- `marks/`: monochrome platform marks, copied from the landing page (`public/platforms/mono/`)
- `glyphs.json`: JetBrains Mono Regular outlines for printable ASCII and β, so labels are drawn as
  paths and need no font. `make-glyphs.mjs` rebuilds it from the font's TTF:
  `node tools/coverage/make-glyphs.mjs JetBrainsMono-Regular.ttf`
- `OFL.txt`: the JetBrains Mono license (SIL Open Font License 1.1)
- `fixtures/overview.mdx`: a copy of the docs page, used by the tests
