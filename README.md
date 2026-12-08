# Day Trader Skills (للأسهم الأمريكية)

11 Claude Code skills for day trading US stocks, installed under `.claude/skills/`.
Source: [Jakeschincariol/day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) (MIT, no API key, free public data).

| command | job |
| --- | --- |
| `/trader-scanner` | Scan charts for setups: opening-range breakouts, bull flags, oversold bounces |
| `/trader-news` | Breaking news and SEC 8-K filings on your watchlist |
| `/trader-entry` | Watch a setup bar by bar and call the entry |
| `/trader-exit` | Set stop and target before entry |
| `/trader-timemachine` | Replay the trade 10,000 times plus every past time the setup fired |
| `/trader-budget` | Size the position to your budget and max loss per trade |
| `/trader-risk` | Check the order against your limits, PASS or BLOCK |
| `/trader-broker` | Send the approved order to the broker (paper by default, never without your yes) |
| `/trader-alerts` | Price, stop, target and opening-bell alerts |
| `/trader-analyst` | Earnings analysis from SEC EDGAR |
| `/trader-pelosi` | Congress stock-trade disclosures |

Flow for one trade:

```
scanner -> news -> entry -> exit -> timemachine -> budget -> risk -> broker
```

Requirements: Python 3.8+, nothing to pip install. The SEC tools need a user agent:
set `SEC_USER_AGENT="Your Name you@example.com"` or put `sec_user_agent` in `trader/config.json`.

Nothing here places an order on its own. Not financial advice.
