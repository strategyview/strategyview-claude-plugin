---
expect:
  workspace_id: string
  script: string
  start: number
  end: number
---

source: /ohlc/bars?tradingPairId=2&timeframe=1h
as_of: 2026-09-14T00:00:00.000Z

{"chart":{"exchange":"binance","market":"perpetual","symbol":"BTC","timeframe":"1h"},"candles":169,"first_candle":"2026-09-07T00:00:00.000Z","last_candle":"2026-09-14T00:00:00.000Z","initial_capital":100000,"metrics":{"net_profit":-53.205617213603674,"net_profit_percent":-0.05320561721360367,"max_drawdown":53.205617213603674,"max_drawdown_percent":0.05320561721360367,"total_closed_trades":3,"winning_trades":0,"losing_trades":3,"percent_profitable":0,"profit_factor":0,"gross_profit":0,"gross_loss":53.205617213603674},"assumptions":{"commission_percent":0,"slippage_percent":0,"fill":"next_open","stop_and_target_in_one_candle":"the stop is assumed","open_position_at_the_end":"left out of the metrics","past_results":"they do not promise future ones"},"open_position":{"side":"long","entry_time":"2026-09-13T18:00:00.000Z","entry_price":77120,"quantity":0.12959905910631014,"unrealized_profit":67.39151073528127},"last_trades":{"columns":["index","side","entry_time","entry_price","exit_time","exit_price","quantity","profit"],"rows":[[1,"long","2026-09-08T04:00:00.000Z",77020,"2026-09-09T00:00:00.000Z",76890,0.12983640612827838,-16.87873279667619],[2,"long","2026-09-10T07:00:00.000Z",77040,"2026-09-10T18:00:00.000Z",76930,0.12978079084527952,-14.275886992980746],[3,"long","2026-09-11T23:00:00.000Z",77070,"2026-09-13T00:00:00.000Z",76900,0.1297117495526279,-22.050997423946743]],"earlier_trades_left_out":0}}
