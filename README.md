[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/dazhuang30/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/dazhuang30/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Launch Radar

A token launch radar that runs entirely offline in a web browser: it ranks
pre-token protocols by implied airdrop value and shows how to farm each one.
Open `dashboard/index.html` — no server, no build step, no network requests.

[Enter the bounty on make.fun](https://make.fun/bounty/token-radar-01)

## What it does

- **Ranked board** — 198 pre-token protocols ranked by implied value, derived
  only from the sealed snapshot's own figures (TVL, seven-day growth, age with
  no token). Every one of the 40 watchlist protocols is covered, plus every
  other protocol that may still launch a token.
- **Set aside, not mixed in** — wrapped, staked and bridged products of tokens
  that already trade (WBTC, staked ETH and the like), centralised exchanges and
  versioned pools are shown apart with their reason, never ranked as launches.
- **Radar sections** — watchlist, new launches, hot and trending, nearing
  launch, largest capital flows, risk watch, live-token protocols.
- **Detail view** — each protocol's model breakdown (TVL, growth and maturity
  multipliers, size dampener, implied value) and a seven-step farm plan with
  costs and times.
- **Model sandbox** — move the sliders and the board re-ranks live; the
  sandbox changes the view only, the submitted board is the stated model.
- **Charts** — top 10 by implied value and the TVL share by category, drawn as
  inline SVG from the same data.

## Layout

- `main.ts` — the entrypoint: reads the sealed snapshot, scores the board,
  writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/`,
  and writes `dossier.json`.
- `lib/model.ts` — the radar-2 model, the board, the farm plans and the
  sections, all derived from the snapshot.
- `dashboard/` — the static page (`index.html`, `app.css`, `app.js`).
- `screenshots/` — the board, a protocol's detail view and a filtered view.
- `vendor/makefun-board.ts` — the make.fun dossier library, unchanged.

## How to run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Node 22 or later. The program runs twice and writes the same bytes both times.
