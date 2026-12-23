---
expect:
  exchange: [binance, bybit, coinbase, gate, okx]
  symbol: string
  timeframe: string
---

source: /ohlc/bars?tradingPairId=2&timeframe={{input.timeframe}}
as_of: 2026-09-14T12:00:00.000Z

{"type":"ohlc_history","exchange":"binance","market":"perpetual","symbol":"BTCUSDT","timeframe":"1h","timeframe_seconds":3600,"is_closed":false,"columns":["t","o","h","l","c","v"],"rows_returned":6,"oldest_rows_dropped":0,"rows":[[1789322400000,77120,77480,76990,77410,1820],[1789326000000,77410,77900,77350,77860,2410],[1789329600000,77860,78120,77610,77690,2990],[1789333200000,77690,77740,77010,77080,3150],[1789336800000,77080,77320,76880,77250,2040],[1789340400000,77250,77660,77200,77590,1760]]}
