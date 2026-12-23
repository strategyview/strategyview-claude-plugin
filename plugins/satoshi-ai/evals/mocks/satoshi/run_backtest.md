---
expect:
  workspace_id: string
  script: string
  start: number
  end: number
---

source: /ohlc/bars?tradingPairId=2&timeframe=1h
as_of: 2026-09-14T00:00:00.000Z

{"chart":{"exchange":"binance","market":"perpetual","symbol":"BTC","timeframe":"1h"},"candles":169,"first_candle":"2026-09-07T00:00:00.000Z","last_candle":"2026-09-14T00:00:00.000Z","initial_capital":100000,"metrics":{"net_profit":14.5694250552652,"net_profit_percent":0.014569425055265197,"max_drawdown":44.14437808361465,"max_drawdown_percent":0.04414437808361465,"total_closed_trades":3,"winning_trades":2,"losing_trades":1,"percent_profitable":66.66666666666666,"profit_factor":1.3300403287519194,"gross_profit":58.71380313887985,"gross_loss":44.14437808361465},"assumptions":{"commission_percent":0,"slippage_percent":0,"fill":"next_open","stop_and_target_in_one_candle":"the stop is assumed","open_position_at_the_end":"left out of the metrics","past_results":"they do not promise future ones"},"open_position":{"side":"long","entry_time":"2026-09-13T18:00:00.000Z","entry_price":77120,"quantity":0.12968694168186629,"unrealized_profit":67.43720967457047},"last_trades":{"columns":["index","side","entry_time","entry_price","exit_time","exit_price","quantity","profit"],"rows":[[1,"long","2026-09-08T04:00:00.000Z",77020,"2026-09-09T01:00:00.000Z",76680,0.12983640612827838,-44.14437808361465],[2,"long","2026-09-10T03:00:00.000Z",76360,"2026-09-10T22:00:00.000Z",76390,0.13090080620994812,3.9270241862984436],[3,"long","2026-09-11T21:00:00.000Z",76630,"2026-09-12T23:00:00.000Z",77050,0.13044471179186048,54.7867789525814]],"earlier_trades_left_out":0}}
