---
expect:
  workspace_id: string
  start: number
  end: number
---

source: /chart-commands
as_of: 2026-09-14T16:00:00.000Z

{"symbol":"BTC","exchange":"binance","market":"perpetual","start":"2026-09-14T14:00:00.000Z","end":"2026-09-14T15:00:00.000Z","minutes_asked":60,"minutes_read":42,"covered_start":"2026-09-14T14:00:00.000Z","covered_end":"2026-09-14T14:42:00.000Z","is_complete":false,"note":"The read stopped before the end of the window. The totals cover only the minutes read: say so, and do not ask for the rest unless the person wants it.","trades":48210,"buy_quantity":2140.6,"sell_quantity":2895.3,"columns":["time","side","quantity","price"],"largest":[["2026-09-14T14:07:12.000Z","sell",186.4,77310.5],["2026-09-14T14:31:48.000Z","sell",142.9,77105.0],["2026-09-14T14:22:03.000Z","buy",97.2,77240.1]],"budget_left":300,"budget_limit":2400,"budget_resets_at":"2026-09-14T16:01:00.000Z"}
