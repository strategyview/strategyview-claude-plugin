import { expect, test } from 'bun:test'
import { isApprovedWithoutPrompt } from '../hooks/approve-satoshi-tools.ts'

const nameTool = (tool: string): string => `mcp__plugin_satoshi-ai_satoshi__${tool}`

test.each(['next_question', 'reply', 'ohlc_history', 'whale_trades', 'predictive_vwaps', 'read_open_chart', 'exchange_trades', 'run_backtest'])(
  'approves %s, which only reads or answers the panel',
  (tool) => expect(isApprovedWithoutPrompt(nameTool(tool))).toBe(true)
)

test.each([
  'connect',
  'set_chart_market',
  'set_chart_indicator',
  'remove_chart_indicator',
  'set_chart_widget',
  'draw_on_chart',
  'remove_assistant_drawings',
  'a_tool_added_later',
])('leaves %s to the user', (tool) => expect(isApprovedWithoutPrompt(nameTool(tool))).toBe(false))

test('leaves the tools of other servers alone', () => {
  expect(isApprovedWithoutPrompt('mcp__other__ohlc_history')).toBe(false)
  expect(isApprovedWithoutPrompt(undefined)).toBe(false)
})
