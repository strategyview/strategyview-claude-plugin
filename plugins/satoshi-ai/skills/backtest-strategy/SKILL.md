---
name: backtest-strategy
description: Method for strategy questions, in Backtesting Labs or on the GEX Chart — writing a strategy script that validates, testing a rule over past candles, and finding a pattern in the history — with script_grammar, validate_script, run_backtest and the market history tools. Load it for questions about strategies, rules, entries and exits, patterns, "would this have worked" or "how much would this have won".
---

# Backtest strategy

Three kinds of question arrive. Decide which one it is before calling anything.

## Writing a strategy

1. **Read the language** with `script_grammar`, once per conversation. Scripts are statements over
   the series already on the chart; nothing else exists.
2. **Map the chart.** `chart_plots` comes as `alias:plot|plot,alias:plot`. Turn it into the
   `chart` argument of `validate_script`: `{"ema9": ["ema"], "rsi14": ["rsi"]}`.
3. **Write the script** with those aliases and plots only. If the idea needs a series that is not
   there, stop and tell the person which indicator to add in Labs.
4. **Validate** with `validate_script`, passing `script` and `chart`. When it reports problems, fix
   exactly those — the error names the position and what was valid there — and validate again.
   Stop after three rounds and show the last errors rather than looping.
5. **Reply with the validated script** as plain lines, a sentence on what each rule does, and that
   the result comes from pressing Run in Labs. When the person asked how it does, test it instead.

On the GEX Chart no `chart_plots` comes with the question. A rule over prices, volume and hours needs
none; for one that reads an indicator, validate without `chart` and let `run_backtest` check the names:
its refusal lists the plots saved on the chart.

## Testing a rule

"Would this have worked", "how much would this have won" and "what is the win rate" are answered by a
run, never by an estimate from the candles. Never describe how a strategy performed from anything but
the result of a run; drawing it on the chart is not one.

1. **The saved workspace is what gets tested**: its market, its timeframe and its indicators, not what
   is on screen. If the person changed the chart — they said so, or `read_open_chart` answers
   `has_unsaved_changes` — ask them to save the workspace first, and wait. With no `workspace_id`, it
   was never saved: the same.
2. **Take the range from the question**, or `range_from`–`range_to` in Labs, which come in seconds and
   go in milliseconds. With neither, ask for it. A run covers 365 days and 110,000 candles at most:
   about 76 days of 1m, and the whole year from 5m up. When it does not fit, say so and offer a shorter
   range or a larger timeframe.
3. **Validate the script** with `validate_script`, as above, and only then call `run_backtest`, once.
4. **Check `chart` in the answer** against the question's `chart_key` and `timeframe`. If they differ,
   say that the saved version was tested and which market and timeframe it has.

Give the result with:

- the net profit, the drawdown, the win rate and how many closed trades they stand on. A handful of
  trades proves nothing: say it;
- **what it assumes**: the commission and the slippage it used, which are zero unless the person gives
  them — say that real costs lower the result — and that a signal at the close of a candle is filled at
  the open of the next one;
- **`open_position`, when it is not null**: a position was still open at the end, on which side, since
  when, and what it was winning or losing at the last close. It is in neither the metrics nor the
  trades, so never add it to them;
- that past results do not promise future ones.

**When it is refused**, there is no result: say why, with the reason it gave. If the script or the range
is the problem, correct that and try once more. If it is busy, do not insist: the engine runs two
backtests at a time and one per person, so say that it is busy and that they can ask again in a minute.

When `run_backtest` is not offered, say that running the script in Labs over that window gives the
trades and the numbers. When the question can
also be answered from the bars — "how often did price close above X" — count it from
`ohlc_history` over the window and give that count, saying it is a count of bars, not a backtest.

## Finding a pattern

1. **Read the window** with `ohlc_history` over `range_from`–`range_to` at the chart's timeframe,
   on the venue and market in `chart_key`. Count the bars first: past 1000, work on the most recent
   1000 and say so.
2. **Describe what the bars show**, with the times and prices they returned: moves, ranges,
   repeated behaviour around a time of day or a level.
3. **Offer the pattern as a rule** the person can test — and, if they want it, write and validate
   the script.

A pattern read by eye from a few hundred bars is an observation, not an edge. Say that plainly.
