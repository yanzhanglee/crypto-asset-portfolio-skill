# Private Portfolio JSON Schema

Use one JSON file as the portable private state for the skill. Keep this file outside public repos and pass it to the skill with `init --config`, `query --config`, or the `CRYPTO_ASSET_CONFIG` environment variable.

## Top-level shape

```json
{
  "version": "v1",
  "meta": {},
  "cexAccounts": [],
  "wallets": [],
  "defiPositions": [],
  "validation": {}
}
```

## `meta`

- `workspaceName`: Human label for the portfolio.
- `baseCurrency`: Currently use `USD`.
- `timezone`: Preferred display timezone, for example `Asia/Shanghai`.
- `alchemyApiKey`: Optional but recommended for EVM ERC20 discovery.
- `zerionApiKey`: Optional, required for Zerion DeFi enrichment.
- `notes`: Free-form private notes.

## `cexAccounts`

Each item describes one read-only exchange API credential.

```json
{
  "label": "Binance Main",
  "exchange": "binance",
  "apiKey": "",
  "apiSecret": "",
  "passphrase": "",
  "accountScope": "spot,funding",
  "recvWindow": "10000",
  "environment": "production",
  "notes": ""
}
```

Supported `exchange` values: `binance`, `bitget`, `okx`.

Use read-only API keys. Do not enable trading, withdrawal, or transfer permissions. Use IP allowlists when the exchange supports them.

Default scopes:

- Binance: `spot,funding,simple_earn_flexible,simple_earn_locked,cross_margin,isolated_margin,um_futures,cm_futures,subaccount_spot,subaccount_margin,subaccount_um_futures,subaccount_cm_futures`
- Bitget: `spot,futures,cross_margin,savings_flexible,savings_fixed,overview`
- OKX: `trading,funding,savings,overview`

## `wallets`

Each item describes one on-chain wallet.

```json
{
  "label": "Main EVM Wallet",
  "chain": "all_evm",
  "address": "",
  "assetScope": "auto",
  "rpcUrl": "",
  "tokenContracts": "",
  "tags": "",
  "notes": ""
}
```

Supported EVM chain values include `all_evm`, `ethereum`, `arbitrum`, `base`, `optimism`, `bsc`, `polygon`, `worldchain`, and `xlayer`.

`rpcUrl` is optional for supported public/default RPC paths, but a private RPC is more reliable.

## `defiPositions`

Use manual DeFi positions when automatic wallet enrichment is not enough.

```json
{
  "protocol": "Zerion",
  "chain": "ethereum",
  "rpcUrl": "",
  "address": "",
  "positionType": "portfolio",
  "resolver": "zerion",
  "assets": "",
  "notes": ""
}
```

Supported `resolver` values:

- `zerion`: Address-level DeFi and portfolio view through Zerion.
- `venus`: Venus lending positions on BSC.
- `morpho`: Morpho positions.
- `wlfi_unlock`: WLFI locked-token balance.

## `validation`

- `minBalanceThreshold`: Hide low-value rows below this USDT threshold, unless in `focusAssets`.
- `ignoredTokens`: Comma-separated token symbols to suppress.
- `focusAssets`: Comma-separated token symbols to always keep.
- `stablecoinSymbols`: Comma-separated stablecoin symbols for exposure calculations.
- `referenceCost`: Optional RMB cost basis for reference profit.
- `targetProfit`: Optional RMB target profit for progress calculation.
- `autoDetectDefi`: Use `"true"` to enrich wallets with automatic Venus/Zerion/Morpho/WLFI checks, or `"false"` to skip automatic DeFi checks for faster and quieter queries.
- `snapshotFrequency`: Informational, for example `daily` or `weekly`.

## Import and Query Examples

```bash
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js schema
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js init --config /private/portfolio.json
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js export --output /private/exported-portfolio.json
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js export --redact
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view summary
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view summary --no-auto-defi
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view assets --format json --top 50
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --config /private/portfolio.json --view accounts
```
