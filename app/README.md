# غرفة التداول

Arabic, RTL day-trading cockpit for the trader skills in `../.claude/skills`. Shows one decision for the day (NVDA, 2026-12-08) with the Time Machine fan chart, the eight-step pipeline, key levels, news, a ⌘K command palette, a rules drawer and a paper order ticket.

Built with Vite + React + TypeScript, Tailwind CSS v4, shadcn/ui-style components on Radix Primitives, cmdk, Sonner, Vaul, Tabler Icons, Recharts, and Magic UI-style effects (border beam, shimmer button, number ticker) on Motion.

```bash
pnpm install
pnpm dev      # local
pnpm build    # dist/
```

Data in `src/data/nvda.ts` was generated from the skills' outputs in `../trader/` and Yahoo's free delayed chart data. Not financial advice.
