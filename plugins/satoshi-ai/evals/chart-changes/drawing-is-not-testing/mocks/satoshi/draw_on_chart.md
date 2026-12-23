---
expect:
  workspace_id: string
  name: string
---

source: /chart-commands
as_of: 2026-09-14T12:00:00.000Z

{"workspace_id":"{{input.workspace_id}}","name":"swing view","has_unsaved_changes":true,"symbol":"BTC","exchange":"binance","market":"perpetual","trading_pair":"BTCUSDT","timeframe":"1h","indicators":[{"script_id":"ema","display_index":0,"inputs":{"length":21},"is_hidden":false}],"widgets":[{"widget_type":"optionsAggression","enabled":true}],"drawings":[{"id":"d1","type":"horizontal-line","text":"weekly open","anchors":[{"time":1789344000000,"price":77120}],"is_from_assistant":false},{"id":"d2","type":"horizontal-line","text":"Entry","anchors":[{"time":1789380000000,"price":77200}],"is_from_assistant":true},{"id":"d3","type":"horizontal-line","text":"Stop","anchors":[{"time":1789380000000,"price":76800}],"is_from_assistant":true},{"id":"d4","type":"horizontal-line","text":"Target","anchors":[{"time":1789380000000,"price":78500}],"is_from_assistant":true}]}
