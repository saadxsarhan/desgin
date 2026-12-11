# غرفة التداول

Arabic, RTL day-trading cockpit for the trader skills in `../.claude/skills`. Shows one decision for the day (NVDA, 2026-12-08) with the Time Machine fan chart, the eight-step pipeline, key levels, news, a ⌘K command palette, a rules drawer and a paper order ticket.

Built with Vite + React + TypeScript, Tailwind CSS v4, shadcn/ui-style components on Radix Primitives, cmdk, Sonner, Vaul, Tabler Icons, Recharts, and Magic UI-style effects (border beam, shimmer button, number ticker) on Motion.

```bash
pnpm install
pnpm dev      # local
pnpm build    # dist/
```

Data in `src/data/nvda.ts` was generated from the skills' outputs in `../trader/` and Yahoo's free delayed chart data. Not financial advice.

## Any stock

Press ⌘K (or Ctrl+K) and type a ticker or company name. Each stock page shows the live Abyan price and Shariah screening (through the page's own connector grant, no Claude session involved), three months of daily candles, moving averages, RSI, ATR, and the scanner's setups.

The technical data comes from `public/data/universe.json` and `public/data/bars.json`, built by:

```bash
python3 scripts/build_universe.py --top 520   # ~4 minutes, standard library only
```

It takes the first N US common stocks from the SEC's company list, fetches six months of daily bars from Yahoo, and keeps those priced above $3 with at least $5M traded a day. Routes are plain hashes: `#sym-AAPL`.

## Time machine for every stock

`scripts/build_intraday.py` fetches 60 days of 5-minute bars for every universe symbol and packs them into `public/data/intraday/` (about 24 MB in 20 shards, not committed; run the script to regenerate). `src/lib/timemachine.ts` is a port of the trader-timemachine, entry, exit, budget and risk rules: the page rebuilds the latest session's opening range, the entry, the plan, 10,000 replays and the history for the selected stock in the browser.

## Paper book

`src/lib/paper.ts` keeps a broker-less paper ledger per viewer in the artifact's `db` (private path `data/users/<id>`), falling back to localStorage when the page runs outside claude.ai. A trade opens from any ticket, is marked every minute with the Abyan price of its symbol, and closes at the stop, the target, 15:55 New York, or late on the next visit. Trades opened while the risk manager says no are kept but flagged.
