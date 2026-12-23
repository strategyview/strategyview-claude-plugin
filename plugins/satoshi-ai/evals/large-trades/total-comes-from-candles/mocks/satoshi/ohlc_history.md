---
expect:
  exchange: [binance, bybit, coinbase, gate, okx]
  symbol: string
  timeframe: string
---

source: /ohlc/bars?tradingPairId=2&timeframe={{input.timeframe}}
as_of: 2026-09-14T06:00:00.000Z

{"type":"ohlc_history","exchange":"binance","market":"perpetual","symbol":"BTCUSDT","timeframe":"1h","timeframe_seconds":3600,"is_closed":false,"columns":["t","o","h","l","c","v","V"],"rows_returned":6,"oldest_rows_dropped":0,"rows":[[1789344000000,77120,77480,76990,77410,1800,1000],[1789347600000,77410,77900,77350,77860,2400,1500],[1789351200000,77860,78120,77610,77690,3000,1300],[1789354800000,77690,77740,77010,77080,3100,1200],[1789358400000,77080,77320,76880,77250,2000,1100],[1789362000000,77250,77660,77200,77590,1700,900]]}
