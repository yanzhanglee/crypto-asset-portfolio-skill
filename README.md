# Crypto Asset Portfolio Skill

Personal crypto portfolio Skill for live read-only queries across CEX accounts, on-chain wallets, and selected DeFi sources.

## Install Runtime Dependencies

```bash
cd assets/runtime
npm install
```

## Initialize

```bash
node scripts/portfolio-cli.js init --config /path/to/private-portfolio.json
```

## Query

```bash
node scripts/portfolio-cli.js query --view summary --no-auto-defi
node scripts/portfolio-cli.js query --view assets --format json --top 50
node scripts/portfolio-cli.js query --view accounts --format json
```

Keep the private portfolio JSON outside git. Use read-only exchange API keys only.
