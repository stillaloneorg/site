// Fred: nothing here is secret; every value is printed on the public page. Set an entry
// only by a pull request recording what you checked. Staging's Patreon and Buy Me a
// Coffee stay UNSET. Never put the same value in both blocks.
export const UNSET = "UNSET" as const;
export type Unset = typeof UNSET;

export type StripeEntry = { url: string; donorTypesAmount: true };
export type PlatformEntry = { url: string; projectPage: true };
export type AddressEntry = {
  address: string;
  receivesOnNetwork: true;
  optedInToUsdc?: true;
  noTransparentReceiver?: true;
};

export const coins = [
  { id: "btc", name: "Bitcoin", ticker: "BTC", network: "the Bitcoin network" },
  { id: "eth", name: "Ethereum", ticker: "ETH", network: "Ethereum mainnet, not a layer-2 network" },
  { id: "sol", name: "Solana", ticker: "SOL", network: "the Solana network" },
  { id: "algo", name: "Algorand", ticker: "ALGO", network: "the Algorand network" },
  { id: "sui", name: "Sui", ticker: "SUI", network: "the Sui network" },
  { id: "ada", name: "Cardano", ticker: "ADA", network: "the Cardano network" },
  { id: "night", name: "Night", ticker: "NIGHT", network: "the Cardano network" },
  { id: "xmr", name: "Monero", ticker: "XMR", network: "the Monero network" },
  { id: "zec", name: "Zcash", ticker: "ZEC", network: "the Zcash network" },
  { id: "usdc-ethereum", name: "USD Coin", ticker: "USDC", network: "Ethereum mainnet, not a layer-2 network" },
  { id: "usdc-solana", name: "USD Coin", ticker: "USDC", network: "the Solana network" },
  { id: "usdc-algorand", name: "USD Coin", ticker: "USDC", network: "the Algorand network" },
  { id: "usdc-sui", name: "USD Coin", ticker: "USDC", network: "the Sui network" },
] as const;

export type CoinId = (typeof coins)[number]["id"];
export type Rails = {
  stripe: StripeEntry | Unset;
  patreon: PlatformEntry | Unset;
  buymeacoffee: PlatformEntry | Unset;
  addresses: Record<CoinId, AddressEntry | Unset>;
};
export type Hosts = { stripe: readonly string[]; patreon: readonly string[]; buymeacoffee: readonly string[] };
// Stripe's host is written from Fred's first Payment Link, in the same pull request that sets it.
export const hosts: Hosts = {
  stripe: [],
  patreon: ["patreon.com", "www.patreon.com"],
  buymeacoffee: ["buymeacoffee.com"],
};

export const rails: { staging: Rails; production: Rails } = {
  staging: {
    stripe: UNSET, // PLACEHOLDER — UNSET
    patreon: UNSET, // PLACEHOLDER — UNSET
    buymeacoffee: UNSET, // PLACEHOLDER — UNSET
    addresses: {
      btc: UNSET, // PLACEHOLDER — UNSET
      eth: UNSET, // PLACEHOLDER — UNSET
      sol: UNSET, // PLACEHOLDER — UNSET
      algo: UNSET, // PLACEHOLDER — UNSET
      sui: UNSET, // PLACEHOLDER — UNSET
      ada: UNSET, // PLACEHOLDER — UNSET
      night: UNSET, // PLACEHOLDER — UNSET
      xmr: UNSET, // PLACEHOLDER — UNSET
      zec: UNSET, // PLACEHOLDER — UNSET
      "usdc-ethereum": UNSET, // PLACEHOLDER — UNSET
      "usdc-solana": UNSET, // PLACEHOLDER — UNSET
      "usdc-algorand": UNSET, // PLACEHOLDER — UNSET
      "usdc-sui": UNSET, // PLACEHOLDER — UNSET
    },
  },
  production: {
    stripe: UNSET, // PLACEHOLDER — UNSET
    patreon: UNSET, // PLACEHOLDER — UNSET
    buymeacoffee: UNSET, // PLACEHOLDER — UNSET
    addresses: {
      btc: UNSET, // PLACEHOLDER — UNSET
      eth: UNSET, // PLACEHOLDER — UNSET
      sol: UNSET, // PLACEHOLDER — UNSET
      algo: UNSET, // PLACEHOLDER — UNSET
      sui: UNSET, // PLACEHOLDER — UNSET
      ada: UNSET, // PLACEHOLDER — UNSET
      night: UNSET, // PLACEHOLDER — UNSET
      xmr: UNSET, // PLACEHOLDER — UNSET
      zec: UNSET, // PLACEHOLDER — UNSET
      "usdc-ethereum": UNSET, // PLACEHOLDER — UNSET
      "usdc-solana": UNSET, // PLACEHOLDER — UNSET
      "usdc-algorand": UNSET, // PLACEHOLDER — UNSET
      "usdc-sui": UNSET, // PLACEHOLDER — UNSET
    },
  },
};

export function railsFor(environment: string | undefined): Rails {
  if (environment === "production") return rails.production;
  if (environment === "staging") return rails.staging;
  return {
    stripe: UNSET,
    patreon: UNSET,
    buymeacoffee: UNSET,
    addresses: {
      btc: UNSET, eth: UNSET, sol: UNSET, algo: UNSET, sui: UNSET, ada: UNSET,
      night: UNSET, xmr: UNSET, zec: UNSET, "usdc-ethereum": UNSET,
      "usdc-solana": UNSET, "usdc-algorand": UNSET, "usdc-sui": UNSET,
    },
  };
}

function object(entry: unknown): entry is Record<string, unknown> {
  return typeof entry === "object" && entry !== null;
}

export function readyLink(entry: unknown, allowed: readonly string[], field: "donorTypesAmount" | "projectPage"): string | null {
  if (!object(entry) || entry[field] !== true || typeof entry.url !== "string") return null;
  try {
    const url = new URL(entry.url);
    if (url.protocol !== "https:" || url.username || url.password || url.port || entry.url !== url.href) return null;
    return allowed.some(host => host.toLowerCase() === url.hostname.toLowerCase()) ? url.href : null;
  } catch {
    return null;
  }
}

export function readyAddress(coin: (typeof coins)[number], entry: unknown): string | null {
  if (!object(entry) || entry.receivesOnNetwork !== true || typeof entry.address !== "string"
    || entry.address === UNSET || !/^[A-Za-z0-9]{1,256}$/.test(entry.address)) return null;
  if (coin.id === "usdc-algorand" && entry.optedInToUsdc !== true) return null;
  if (coin.id === "zec" && (entry.noTransparentReceiver !== true
    || !(entry.address.startsWith("zs1") || entry.address.startsWith("u1")))) return null;
  return entry.address;
}

export function readyRails(r: Rails, h: Hosts) {
  return {
    stripe: readyLink(r.stripe, h.stripe, "donorTypesAmount"),
    patreon: readyLink(r.patreon, h.patreon, "projectPage"),
    buymeacoffee: readyLink(r.buymeacoffee, h.buymeacoffee, "projectPage"),
    coins: coins.flatMap(coin => {
      const address = readyAddress(coin, r.addresses[coin.id]);
      return address === null ? [] : [{ coin, address }];
    }),
  };
}
