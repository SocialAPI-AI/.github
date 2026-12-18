# .github

This repo holds the public profile of the SocialAPI-AI organization on GitHub. GitHub shows `profile/README.md` at the top of [github.com/SocialAPI-AI](https://github.com/SocialAPI-AI).

## Layout

- `profile/README.md`: the page.
- `profile/assets/page/`: the banner and the SDK and tool cards, each as a light and a dark SVG. They are generated. Do not edit them by hand.
- `profile/assets/coverage/`: the platform coverage chart.
- `tools/page/`: the scripts that generate and preview the page artwork.
- `tools/coverage/`: the script that draws the coverage chart from the public docs. Its README explains how to run it.
- `.github/workflows/coverage.yml`: redraws the coverage chart every Monday and commits it when it changed.

The tools are plain Node 22 scripts that use only the standard library. There is no `package.json`.

## Regenerate the banner and cards

```bash
BRAND_DIR=/path/to/website node tools/page/build.mjs
```

The script outlines all text to paths, so the SVGs need no font. It reads Satoshi and the platform marks from `BRAND_DIR`, the folder of the website's checkout that holds `app/fonts/` and `public/`. Regenerating the artwork needs these brand files, which are not public. Without them the script stops and writes nothing. On its first run it downloads Sora and JetBrains Mono into `tools/page/.cache/`. The same inputs always give the same files. Commit the SVGs it writes. Font licenses are in `tools/page/FONTS.md`.

## Preview

```bash
node tools/page/preview.mjs
```

The preview renders `profile/README.md` through GitHub's Markdown API (`gh` must be signed in) with GitHub's Markdown styles, then screenshots it with headless Chrome:

- `preview/page-846-light.png` and `preview/page-846-dark.png`: the desktop column.
- `preview/page-292-light.png` and `preview/page-292-dark.png`: the column on a 390px phone.
- `preview/banner-frame-light.png` and `preview/banner-frame-dark.png`: a still frame of the banner mid-animation.

The script fails when two banner frames taken 2 seconds apart are the same. Set `CHROME` if Chrome is not at `C:/Program Files/Google/Chrome/Application/chrome.exe`. The `preview/` folder is ignored by git.

## Check

```bash
node --test tools/page/page.test.mjs
node --test tools/page/font.test.mjs
node --test tools/coverage/build.test.mjs
```

`page.test.mjs` checks the SVG rules (no script, no SMIL, no `<text>`, no external reference, at most 300 KB), the reduced-motion rule in the banner, the image paths and alt text in the README, the repos it links, the install table, and the writing rules. `font.test.mjs` checks the font reader that outlines the text; its Satoshi test runs only with `BRAND_DIR` set. `tools/coverage/build.test.mjs` checks the coverage chart script on a saved copy of the docs page.
