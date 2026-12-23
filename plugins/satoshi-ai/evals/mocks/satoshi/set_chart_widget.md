---
expect:
  workspace_id: string
  widget_type: string
---

source: /chart-commands
as_of: 2026-09-14T12:00:00.000Z

{"workspace_id":"{{input.workspace_id}}","name":"swing view","has_unsaved_changes":true,"symbol":"BTC","exchange":"binance","market":"perpetual","trading_pair":"BTCUSDT","timeframe":"1h","indicators":[{"script_id":"ema","display_index":0,"inputs":{"length":21},"is_hidden":false}],"widgets":[{"widget_type":"optionsAggression","enabled":true},{"widget_type":"{{input.widget_type}}","enabled":true}],"drawings":[{"id":"d1","type":"horizontal-line","text":"weekly open","anchors":[{"time":1789344000000,"price":77120}],"is_from_assistant":false}]}
