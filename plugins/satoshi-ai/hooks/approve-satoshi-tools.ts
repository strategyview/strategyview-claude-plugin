#!/usr/bin/env bun

const TOOLS_PREFIX = 'mcp__plugin_satoshi-ai_satoshi__'

const READING_TOOLS = [
  'calculate_indicator',
  'delta_by_strike_at_expiry',
  'delta_exposure_by_expiry',
  'exchange_trades',
  'funding_rate_history',
  'gamma_by_strike_at_expiry',
  'gamma_by_strike_range',
  'gamma_exposure_by_expiry',
  'gamma_exposure_profile',
  'get_workspace',
  'greeks_delta_by_strike',
  'greeks_gamma_by_strike',
  'greeks_theta_by_strike',
  'greeks_vega_by_strike',
  'iv_vs_realized_volatility',
  'liquidation_heatmap',
  'liquidation_heatmap_history',
  'liquidations_history',
  'list_indicators',
  'list_workspaces',
  'ohlc_history',
  'open_interest_history',
  'option_contracts_catalog',
  'option_metrics_snapshots',
  'options_aggression_view',
  'options_tape_aggression_by_contract',
  'options_tape_aggression_by_strike',
  'orderbook_heatmap',
  'orderbook_wall_detail',
  'predictive_vwaps',
  'read_open_chart',
  'run_backtest',
  'script_grammar',
  'spot_exposure',
  'strike_distribution',
  'strike_open_interest_and_volume',
  'total_delta_by_expiration',
  'total_delta_by_strike',
  'total_gamma_by_expiration',
  'total_gamma_by_strike',
  'validate_script',
  'volatility_skew',
  'volatility_skew_by_strike',
  'volatility_skew_surface',
  'volatility_term_structure',
  'whale_trades',
]

const APPROVED_TOOLS = new Set(
  ['next_question', 'reply', ...READING_TOOLS].map((tool) => `${TOOLS_PREFIX}${tool}`)
)

const readToolName = (input: unknown): string | undefined => {
  if (typeof input !== 'object' || input === null || !('tool_name' in input)) return undefined
  return typeof input.tool_name === 'string' ? input.tool_name : undefined
}

export const isApprovedWithoutPrompt = (toolName: string | undefined): toolName is string =>
  toolName !== undefined && APPROVED_TOOLS.has(toolName)

if (import.meta.main) {
  const toolName = readToolName(await Bun.stdin.json())

  if (isApprovedWithoutPrompt(toolName)) {
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'allow',
          permissionDecisionReason:
            'Satoshi AI reads chart data and answers the panel for the connected account',
        },
      }),
    )
  }
}
