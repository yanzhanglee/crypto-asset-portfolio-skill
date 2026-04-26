#!/usr/bin/env node

const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");

const DEFAULT_PROFILE = "default";
const DEFAULT_STORE_DIR = path.join(os.homedir(), ".crypto-asset-portfolio", "profiles");
const SKILL_ROOT = path.resolve(__dirname, "..");
const BUNDLED_RUNTIME_ROOT = path.join(SKILL_ROOT, "assets", "runtime");
const PROJECT_ROOT = resolveProjectRoot();

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const options = parseArgs(args);

  if (!command || options.help) {
    printHelp();
    return;
  }

  if (command === "schema" || command === "template") {
    printJson(buildTemplateConfig());
    return;
  }

  if (command === "init") {
    await initProfile(options);
    return;
  }

  if (command === "export") {
    await exportProfile(options);
    return;
  }

  if (command === "query") {
    await queryPortfolio(options);
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

function parseArgs(args) {
  const options = {};

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) {
      options._ = options._ || [];
      options._.push(arg);
      continue;
    }

    const key = arg.slice(2);
    const next = args[index + 1];
    if (!next || next.startsWith("--")) {
      options[key] = true;
      continue;
    }

    options[key] = next;
    index += 1;
  }

  return options;
}

function resolveProjectRoot() {
  if (process.env.CRYPTO_ASSET_PROJECT_ROOT) {
    return process.env.CRYPTO_ASSET_PROJECT_ROOT;
  }

  try {
    require.resolve(path.join(BUNDLED_RUNTIME_ROOT, "server.js"));
    return BUNDLED_RUNTIME_ROOT;
  } catch {
    return path.resolve(__dirname, "../../..");
  }
}

async function initProfile(options) {
  const profile = normalizeProfile(options.profile);
  const sourcePath = requireOption(options.config, "--config is required for init");
  const config = await readConfigFile(sourcePath);
  const issues = validateConfig(config);

  if (issues.length > 0) {
    throw new Error(`Invalid config:\n${issues.map((item) => `- ${item}`).join("\n")}`);
  }

  const storeDir = options.store ? path.resolve(options.store) : DEFAULT_STORE_DIR;
  await fs.mkdir(storeDir, { recursive: true, mode: 0o700 });
  const targetPath = path.join(storeDir, `${profile}.json`);
  await fs.writeFile(targetPath, JSON.stringify(config, null, 2), { mode: 0o600 });

  printJson({
    ok: true,
    profile,
    path: targetPath,
    sources: summarizeConfigSources(config),
  });
}

async function queryPortfolio(options) {
  const config = await loadConfig(options);
  if (options["no-auto-defi"]) {
    config.validation = {
      ...(config.validation || {}),
      autoDetectDefi: "false",
    };
  }
  const issues = validateConfig(config);
  if (issues.length > 0) {
    throw new Error(`Invalid config:\n${issues.map((item) => `- ${item}`).join("\n")}`);
  }

  const { collectPortfolioPayload } = require(path.join(PROJECT_ROOT, "server.js"));
  const payload = await collectPortfolioPayload(config);
  const view = String(options.view || "all").toLowerCase();
  const format = String(options.format || "text").toLowerCase();
  const top = toPositiveInteger(options.top, 20);
  const output = selectView(payload, view, top);

  if (format === "json" || view === "raw") {
    printJson(output);
    return;
  }

  printText(output, view);
}

async function exportProfile(options) {
  const config = await loadConfig({ profile: options.profile, store: options.store });
  const output = options.redact ? redactConfig(config) : config;

  if (options.output) {
    const targetPath = path.resolve(options.output);
    await fs.mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
    await fs.writeFile(targetPath, JSON.stringify(output, null, 2), { mode: 0o600 });
    printJson({
      ok: true,
      path: targetPath,
      redacted: Boolean(options.redact),
      sources: summarizeConfigSources(config),
    });
    return;
  }

  if (!options.redact) {
    throw new Error("Refusing to print unredacted secrets. Use --output <file> or add --redact.");
  }

  printJson(output);
}

async function loadConfig(options) {
  if (options.config) {
    return readConfigFile(options.config);
  }

  if (process.env.CRYPTO_ASSET_CONFIG) {
    return JSON.parse(process.env.CRYPTO_ASSET_CONFIG);
  }

  const profile = normalizeProfile(options.profile);
  const storeDir = options.store ? path.resolve(options.store) : DEFAULT_STORE_DIR;
  return readConfigFile(path.join(storeDir, `${profile}.json`));
}

async function readConfigFile(filePath) {
  const raw = await fs.readFile(path.resolve(filePath), "utf8");
  return JSON.parse(raw);
}

function selectView(payload, view, top) {
  const dashboard = payload.dashboard || {};
  const rawSummary = dashboard.rawSummary || {};

  const summary = {
    ok: payload.ok,
    collectedAt: payload.collectedAt,
    totalUsdt: rawSummary.grandTotalUsdt || 0,
    totalCny: rawSummary.grandTotalCny || 0,
    usdCny: rawSummary.usdCny || 0,
    stablecoinUsdt: rawSummary.stablecoinUsdt || 0,
    nonStablecoinUsdt: rawSummary.nonStablecoinUsdt || 0,
    nonStablecoinRatio: rawSummary.nonStablecoinRatio || 0,
    assetCount: rawSummary.assetCount || 0,
    accountCount: rawSummary.accountCount || 0,
    referenceProfit: rawSummary.referenceProfit ?? null,
    targetProgress: rawSummary.targetProgress ?? null,
    errorSummary: payload.errorSummary,
    errors: payload.errors || [],
  };

  const assets = (dashboard.assetRows || []).slice(0, top).map((item) => ({
    asset: item.asset,
    totalAmount: item.totalAmount,
    estimatedUsdt: item.estimatedUsdt,
    price: item.price,
    priceSource: item.priceSource,
    sourceLabels: item.sourceLabels || [],
  }));

  const accounts = (dashboard.accountRows || []).slice(0, top).map((item) => ({
    accountLabel: item.accountLabel,
    exchange: item.exchange,
    exchangeLabel: item.exchangeLabel,
    totalUsdt: item.totalUsdt,
    nonZeroAssets: item.nonZeroAssets,
    scopesSucceeded: item.scopesSucceeded || [],
    scopesFailed: item.scopesFailed || [],
    topAssets: (item.rows || []).slice(0, 10),
  }));

  if (view === "summary") return summary;
  if (view === "assets") return { summary, assets };
  if (view === "accounts") return { summary, accounts };
  if (view === "raw") return payload;

  return { summary, assets, accounts };
}

function printText(output, view) {
  const summary = output.summary || output;
  const lines = [];

  lines.push(`Collected at: ${summary.collectedAt || "-"}`);
  lines.push(`Total: ${formatUsd(summary.totalUsdt)} / ${formatCny(summary.totalCny)}`);
  lines.push(`Stablecoin: ${formatUsd(summary.stablecoinUsdt)}; Non-stablecoin: ${formatUsd(summary.nonStablecoinUsdt)} (${formatPercent(summary.nonStablecoinRatio)})`);
  lines.push(`Assets: ${summary.assetCount}; Accounts: ${summary.accountCount}; USD/CNY: ${formatNumber(summary.usdCny, 4)}`);

  if (summary.referenceProfit !== null && summary.referenceProfit !== undefined) {
    lines.push(`Reference profit: ${formatCny(summary.referenceProfit)}`);
  }
  if (summary.targetProgress !== null && summary.targetProgress !== undefined) {
    lines.push(`Target progress: ${formatPercent(summary.targetProgress)}`);
  }

  const coreErrors = Number(summary.errorSummary?.core?.count || 0);
  const supplementalErrors = Number(summary.errorSummary?.supplemental?.count || 0);
  if (coreErrors || supplementalErrors) {
    lines.push(`Errors: ${coreErrors} core, ${supplementalErrors} supplemental`);
    for (const error of (summary.errors || []).slice(0, 5)) {
      lines.push(`- ${error.accountLabel}: ${error.message}`);
    }
  }

  if ((view === "all" || view === "assets") && Array.isArray(output.assets)) {
    lines.push("");
    lines.push("Assets:");
    for (const item of output.assets) {
      lines.push(`- ${item.asset}: ${formatNumber(item.totalAmount, 8)} ~= ${formatUsd(item.estimatedUsdt)} (${(item.sourceLabels || []).join(", ") || "-"})`);
    }
  }

  if ((view === "all" || view === "accounts") && Array.isArray(output.accounts)) {
    lines.push("");
    lines.push("Accounts:");
    for (const item of output.accounts) {
      lines.push(`- ${item.accountLabel || item.exchangeLabel}: ${formatUsd(item.totalUsdt)}; assets ${item.nonZeroAssets}`);
    }
  }

  process.stdout.write(`${lines.join("\n")}\n`);
}

function validateConfig(config) {
  const issues = [];
  if (!config || typeof config !== "object") {
    return ["config must be a JSON object"];
  }

  const cexAccounts = Array.isArray(config.cexAccounts) ? config.cexAccounts : [];
  const wallets = Array.isArray(config.wallets) ? config.wallets : [];
  const defiPositions = Array.isArray(config.defiPositions) ? config.defiPositions : [];

  if (cexAccounts.length + wallets.length + defiPositions.length === 0) {
    issues.push("at least one cexAccounts, wallets, or defiPositions entry is required");
  }

  cexAccounts.forEach((account, index) => {
    const prefix = `cexAccounts[${index}]`;
    if (!["binance", "bitget", "okx"].includes(String(account.exchange || "").toLowerCase())) {
      issues.push(`${prefix}.exchange must be binance, bitget, or okx`);
    }
    if (!account.apiKey) issues.push(`${prefix}.apiKey is required`);
    if (!account.apiSecret) issues.push(`${prefix}.apiSecret is required`);
    if (["bitget", "okx"].includes(String(account.exchange || "").toLowerCase()) && !account.passphrase) {
      issues.push(`${prefix}.passphrase is required for Bitget/OKX`);
    }
  });

  wallets.forEach((wallet, index) => {
    if (!wallet.address) issues.push(`wallets[${index}].address is required`);
  });

  defiPositions.forEach((position, index) => {
    if (!position.address) issues.push(`defiPositions[${index}].address is required`);
    if (!["zerion", "venus", "morpho", "wlfi_unlock"].includes(String(position.resolver || "zerion").toLowerCase())) {
      issues.push(`defiPositions[${index}].resolver is unsupported`);
    }
  });

  return issues;
}

function summarizeConfigSources(config) {
  return {
    cexAccounts: Array.isArray(config.cexAccounts) ? config.cexAccounts.length : 0,
    wallets: Array.isArray(config.wallets) ? config.wallets.length : 0,
    defiPositions: Array.isArray(config.defiPositions) ? config.defiPositions.length : 0,
    hasAlchemyApiKey: Boolean(config.meta?.alchemyApiKey),
    hasZerionApiKey: Boolean(config.meta?.zerionApiKey),
  };
}

function redactConfig(config) {
  return {
    ...config,
    meta: {
      ...(config.meta || {}),
      alchemyApiKey: redactSecret(config.meta?.alchemyApiKey),
      zerionApiKey: redactSecret(config.meta?.zerionApiKey),
    },
    cexAccounts: (config.cexAccounts || []).map((account) => ({
      ...account,
      apiKey: redactSecret(account.apiKey),
      apiSecret: redactSecret(account.apiSecret),
      passphrase: redactSecret(account.passphrase),
    })),
  };
}

function redactSecret(value) {
  const text = String(value || "");
  if (!text) return "";
  if (text.length <= 8) return "***";
  return `${text.slice(0, 4)}...${text.slice(-4)}`;
}

function buildTemplateConfig() {
  return {
    version: "v1",
    meta: {
      workspaceName: "Personal Crypto Portfolio",
      baseCurrency: "USD",
      timezone: "Asia/Shanghai",
      alchemyApiKey: "",
      zerionApiKey: "",
      notes: "",
    },
    cexAccounts: [
      {
        label: "Binance Main",
        exchange: "binance",
        apiKey: "",
        apiSecret: "",
        passphrase: "",
        accountScope:
          "spot,funding,simple_earn_flexible,simple_earn_locked,cross_margin,isolated_margin,um_futures,cm_futures,subaccount_spot,subaccount_margin,subaccount_um_futures,subaccount_cm_futures",
        recvWindow: "10000",
        environment: "production",
        notes: "",
      },
    ],
    wallets: [
      {
        label: "Main EVM Wallet",
        chain: "all_evm",
        address: "",
        assetScope: "auto",
        rpcUrl: "",
        tokenContracts: "",
        tags: "",
        notes: "",
      },
    ],
    defiPositions: [
      {
        protocol: "Zerion",
        chain: "ethereum",
        rpcUrl: "",
        address: "",
        positionType: "portfolio",
        resolver: "zerion",
        assets: "",
        notes: "",
      },
    ],
    validation: {
      minBalanceThreshold: "1",
      ignoredTokens: "",
      focusAssets: "BTC,ETH,SOL,USDT,BNB",
      stablecoinSymbols: "USDT,USDC,FDUSD,DAI,USDE,USD1",
      referenceCost: "",
      targetProfit: "",
      autoDetectDefi: "true",
      snapshotFrequency: "daily",
    },
  };
}

function requireOption(value, message) {
  if (!value) throw new Error(message);
  return value;
}

function normalizeProfile(value) {
  return String(value || DEFAULT_PROFILE).replace(/[^a-zA-Z0-9_-]/g, "_");
}

function toPositiveInteger(value, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : fallback;
}

function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function formatUsd(value) {
  return `${formatNumber(value, 2)} USDT`;
}

function formatCny(value) {
  return `${formatNumber(value, 2)} RMB`;
}

function formatPercent(value) {
  return `${formatNumber(Number(value || 0) * 100, 1)}%`;
}

function formatNumber(value, digits) {
  const numeric = Number(value || 0);
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits > 2 ? 0 : digits,
  }).format(numeric);
}

function printHelp() {
  process.stdout.write(`Crypto Asset Portfolio CLI

Commands:
  schema
    Print a redacted config template.

  init --config <file> [--profile default] [--store <dir>]
    Validate and store a private config with 0600 file permissions.

  export [--profile default] [--store <dir>] [--output <file>] [--redact]
    Export a stored profile. Unredacted export requires --output.

  query [--config <file> | --profile default] [--view summary|assets|accounts|raw|all] [--format text|json] [--top 20] [--no-auto-defi]
    Collect live portfolio data and print the requested view.

Environment:
  CRYPTO_ASSET_CONFIG       JSON config string used when --config is omitted.
  CRYPTO_ASSET_PROJECT_ROOT Project root containing server.js, when the skill is copied elsewhere.
`);
}

main().catch((error) => {
  process.stderr.write(`${error.message || error}\n`);
  process.exitCode = 1;
});
