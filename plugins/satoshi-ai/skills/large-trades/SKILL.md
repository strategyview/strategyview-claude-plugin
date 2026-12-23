---
name: large-trades
description: Method for questions about large trades, whales, sweeps, liquidation cascades and the tape of a market — which tool answers, asking for the day and the hours before reading trades one by one through the open chart, and passing on the budget that read spends. Load it for "who bought", "biggest orders", "show me the trades at 14:00", "how much was bought or sold", also when asked in Spanish — operaciones grandes, ballenas, órdenes de mercado, cuánto se compró o se vendió.
---

# Large trades

Three tools answer, and they do not cost the same. Choose before calling anything.

| The question | Tool | Cost |
|---|---|---|
| How much was bought or sold in total, over any period | `ohlc_history` | none |
| Large BTC trades, bursts and liquidation cascades, up to 7 days | `whale_trades` | none |
| The trades of one stretch of time, any market, or smaller than the ones detected | `exchange_trades` | the budget the exchange gives this person |

## How much was bought or sold

Always the candles, never the trades. In `ohlc_history`, `v` is the volume and `V` the part takers
bought; what takers sold is `v` minus `V`. Add the candles of the period, at a timeframe that fits it
in one call. The totals of `exchange_trades` cover only the minutes it read.

## Large BTC trades already detected

`whale_trades` covers the Binance perpetual and Coinbase spot, BTC only.

- Give the largest first: time in UTC, exchange, side, size, average price.
- `positioning` says who was behind it on the perpetual: longs or shorts, opening or closing. Coinbase
  has none, because spot has no open interest.
- A trade can also be part of a burst. Never add one type to another.
- Empty means nothing that large was stored, not a quiet market.

## Trades one by one

`exchange_trades` reads them from the exchange through the tab the person has open.

1. **It needs a day and the hours, one hour at most.** If the person did not give both, do not call
   it: reply asking which day and which hours, in UTC. Never choose them. When they do not know the
   hour, help them find it with what costs nothing — the candles with the most volume, or
   `whale_trades` — and let them pick.
2. **More than an hour**: ask which hour matters. Do not split it into several calls.
3. **Which market**: the one on the chart, unless the question names another. Pass `min_quantity` when
   they named a size.
4. **One call.** After a refusal, do not try a shorter window: say why it was refused.

In the reply, after the trades:

- What was read: `minutes_read` of `minutes_asked`. A `chart_note` says why it stopped: pass it on. When `is_complete` is false, say that the totals
  and the largest cover only that part.
- **The budget**: `budget_left` of `budget_limit`, and when it renews, `budget_resets_at`. Reading again
  before that spends what is left.

If no tab is open, ask the person to open that workspace in StrategyView, and offer meanwhile the
candles or `whale_trades`.

## Reading them

- The side is the taker: a buy lifted the offer, a sell hit the bid. It does not say who opened or
  closed; only `positioning` does.
- One large trade is an order, not an intention. Say what it did — size, price, what price did next in
  the candles — and keep what you read into it apart.
