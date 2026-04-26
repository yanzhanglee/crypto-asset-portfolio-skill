---
name: crypto-asset-portfolio
description: Query a private crypto portfolio from a portable JSON config containing CEX API credentials, on-chain wallets, provider API keys, and DeFi positions. Use when the user asks for live total assets, asset-by-coin views, account-by-account views, stablecoin/non-stablecoin exposure, RMB conversion, or initialization/import/export of this personal crypto asset monitoring skill.
---

# Crypto Asset Portfolio

## Core Workflow

Use `scripts/portfolio-cli.js` for deterministic work. Do not print or summarize API keys, secrets, passphrases, or full private JSON configs back to the user.

1. Initialize from the user's private JSON when they provide one:

```bash
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js init --config /path/to/private-portfolio.json
```

2. Query live portfolio data:

```bash
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view all
```

3. Choose a narrower view when the user asks a specific question:

```bash
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view summary
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view assets --top 50 --format json
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view accounts --format json
```

Use `--no-auto-defi` for fast summary/account/asset questions when automatic DeFi enrichment is throttled or not needed:

```bash
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js query --view summary --no-auto-defi
```

4. Generate a redacted starter config when the user asks how to export/import:

```bash
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js schema
```

5. Export a stored profile when the user wants to move it to another Agent runtime:

```bash
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js export --output /path/to/private-portfolio.json
node skills/crypto-asset-portfolio/scripts/portfolio-cli.js export --redact
```

## Config Handling

The private JSON is the only portable initialization artifact. It may contain:

- Exchange API credentials for Binance, Bitget, and OKX.
- Provider API keys such as Alchemy and Zerion.
- Wallet addresses, chains, RPC URLs, and manual token contract hints.
- Manual DeFi positions for Zerion, Venus, Morpho, and WLFI Unlock.
- Validation settings such as ignored tokens, focus assets, stablecoin symbols, reference cost, and target profit.
- Optional automatic DeFi enrichment control through `validation.autoDetectDefi`.

Read `references/config-schema.md` when the user asks about the config fields, wants to create a new JSON, or needs import/export guidance.

By default, `init` stores the config at `~/.crypto-asset-portfolio/profiles/default.json` with private file permissions. Use `--profile <name>` for multiple portfolios or `--store <dir>` for a custom local store.

Use `export --output <file>` for full private export. Use `export --redact` only for previews or debugging.

The skill includes a bundled runtime under `assets/runtime`. If you want to force a newer external checkout, set `CRYPTO_ASSET_PROJECT_ROOT` to the directory containing `server.js` before running queries.

After copying this skill to another Agent machine, install Node dependencies once from the bundled runtime:

```bash
cd skills/crypto-asset-portfolio/assets/runtime
npm install
```

## Answer Style

For live portfolio answers, prefer a compact Chinese summary:

- Total assets in USDT and RMB.
- Stablecoin and non-stablecoin exposure.
- Top assets by estimated USDT value.
- Top accounts by estimated USDT value.
- Core errors first when any source failed.

Use `--format json` when exact rows are needed for further analysis. Use text output for ordinary conversational answers.

## Safety

Never echo secrets. If a command fails with an authentication error, tell the user which account label failed and what category to check: API key, secret, passphrase, read-only permissions, IP allowlist, timestamp/recvWindow, or regional/network access.

Do not modify exchange settings or perform trades. This skill is read-only portfolio monitoring.
