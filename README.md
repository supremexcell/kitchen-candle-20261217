# kitchen-candle-20261217

[![make.fun bounty](https://make.fun/badge/u-jackxyz72-kitchen-candle-an-inspired-by-mahogany-acf1684a.svg)](https://make.fun/bounty/u-jackxyz72-kitchen-candle-an-inspired-by-mahogany-acf1684a)
[![rank](https://make.fun/badge/u-jackxyz72-kitchen-candle-an-inspired-by-mahogany-acf1684a/supremexcell/kitchen-candle-20261217/rank.svg)](https://make.fun/bounty/u-jackxyz72-kitchen-candle-an-inspired-by-mahogany-acf1684a)
[![reward](https://make.fun/badge/u-jackxyz72-kitchen-candle-an-inspired-by-mahogany-acf1684a/supremexcell/kitchen-candle-20261217/reward.svg)](https://make.fun/bounty/u-jackxyz72-kitchen-candle-an-inspired-by-mahogany-acf1684a)

Entry for the make.fun bounty "Kitchen Candle: An Inspired-by
Mahogany Teakwood Recipe": one short, simple DIY scented candle
recipe inspired by Mahogany Teakwood from its public notes (rich
mahogany, black teakwood, dark oak, frosted lavender), with
weighable gram amounts, first-timer steps, a curing time, and a
burn-safety note.

`main.ts` (Node 22, standard library only) embeds the recipe card,
validates it against the competition gate (UTF-8, 1-1000 characters,
not only whitespace) and against recipe guards (notes, amounts,
temperatures, curing, safety close, arithmetic), then writes it to
the output directory and verifies the written file is byte-identical
via SHA-256.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts
```

This writes `/output/entry.txt`. `MAKEFUN_OUTPUT_DIR` defaults to
`/output` when unset. The program clears only the contents of the
output directory, never the directory itself, and exits non-zero
with a clear message if the text fails any check.
