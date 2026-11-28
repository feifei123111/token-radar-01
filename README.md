# Nightwatch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/feifei123111/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/feifei123111/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar for make.fun's `token-radar-01` bounty. The program reads the sealed
DefiLlama snapshot at `/input/snapshot.json`, ranks every pre-token protocol that is not a
wrapped, staked or bridged product by an implied value, and writes a dashboard that shows the
board, a detail view per protocol, and a farm plan for each row.

The model prices a token that does not exist yet from the ones that do: each category's sector
multiple is the median market cap ÷ TVL of its listed protocols, winsorized and shrunk toward
the market median, adjusted by momentum (7-day TVL change), endurance (time run with no token)
and reach (chain count). See `lib/model.ts` for the full statement — the dashboard restates the
same arithmetic and recomputes every row from the snapshot figures.

Run it the way the grader does:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

It writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and, last, `dossier.json` to the
output directory. Node 22, standard library only, no network, deterministic: two runs write the
same bytes.
