// Fred: nothing here is secret; every value is printed on the public page. Set an entry
// only by a pull request recording what you checked. Staging's Patreon and Buy Me a
// Coffee stay UNSET. Never put the same value in both blocks. The ETH, SOL, ALGO and SUI rows
// also offer the stablecoins in `also`, sent to the same address: before setting the ALGO
// address, opt it in to the USDC asset (Algorand refuses an asset the address has not opted
// in to), then set `optedInToUsdc: true`; without it the ALGO row stays hidden.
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
  { id: "eth", name: "Ethereum", ticker: "ETH", network: "Ethereum mainnet, not a layer-2 network", also: ["USDC", "USDT"] },
  { id: "sol", name: "Solana", ticker: "SOL", network: "the Solana network", also: ["USDC", "USDT"] },
  { id: "algo", name: "Algorand", ticker: "ALGO", network: "the Algorand network", also: ["USDC"] },
  { id: "sui", name: "Sui", ticker: "SUI", network: "the Sui network", also: ["USDC"] },
  { id: "ada", name: "Cardano", ticker: "ADA", network: "the Cardano network" },
  { id: "night", name: "Midnight", ticker: "NIGHT", network: "the Cardano network" },
  { id: "xmr", name: "Monero", ticker: "XMR", network: "the Monero network" },
  { id: "zec", name: "Zcash", ticker: "ZEC", network: "the Zcash network" },
] as const;

export type Coin = (typeof coins)[number];
export type CoinId = Coin["id"];

// The tickers a row accepts on its address: its own coin, then the stablecoins of `also`.
export function accepted(coin: Coin): readonly string[] {
  return "also" in coin ? [coin.ticker, ...coin.also] : [coin.ticker];
}
export type Rails = {
  stripe: StripeEntry | Unset;
  patreon: PlatformEntry | Unset;
  buymeacoffee: PlatformEntry | Unset;
  addresses: Record<CoinId, AddressEntry | Unset>;
};
export type Hosts = { stripe: readonly string[]; patreon: readonly string[]; buymeacoffee: readonly string[] };
// Stripe's host is written from Fred's first Payment Link, in the same pull request that sets it.
export const hosts: Hosts = {
  stripe: ["buy.stripe.com"],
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
    },
  },
  production: {
    stripe: { url: "https://buy.stripe.com/8x228s2qv19t1C0fvMbAs00", donorTypesAmount: true },
    patreon: { url: "https://www.patreon.com/stillaloneorg", projectPage: true },
    buymeacoffee: { url: "https://buymeacoffee.com/stillaloneorg", projectPage: true },
    addresses: {
      btc: { address: "bc1qqxxmjfm08rt62707e225uptr57dhdd85fvhfwz", receivesOnNetwork: true },
      eth: { address: "0x5e3da484Fc9dE89ebB0730CD40D9Ff4E8f0D9B79", receivesOnNetwork: true },
      sol: { address: "HE4BwtFUJBuf2XJt3hkXjA1PpHNJr2kPuHbrzrJYFht3", receivesOnNetwork: true },
      algo: { address: "EE6JHRTIIPUY4QYQQRIV673KOMVHO6YX7WP63SCHGOL2TUALGSS5TXM4HY", receivesOnNetwork: true, optedInToUsdc: true },
      sui: { address: "0xef0dd671e733a1824ccd6c621b929bae7722d439444e7ff32fe027e80856cd9e", receivesOnNetwork: true },
      ada: { address: "addr1qy7t77sq8e207dnw3prl59gzc4fkfx2djs6jhsujteq0fd3uhaaqq0j5lumxazz8lg2s932nvjv5m9p490peyhjq7jmq40cup4", receivesOnNetwork: true },
      night: UNSET, // PLACEHOLDER — UNSET (no address yet)
      xmr: { address: "41o6ciheheEhDDAtTqiymdFK2kvVPgdFjBNg4dLj3uGULEXiMArhs76TkkZwkdGS6X1xZP5ZBHnBUVG3jpTMtygsBwxkzVT", receivesOnNetwork: true },
      zec: { address: "u1zugunvt85twh65d4jqw7jekr85jr6jezxcsxyz3f3vwh0mgtzh3jpel7m3tkaquj520yu27vww2zcc8xs47h02dtsudqne3jcpv8tt9hvafez5hmudeuz7qs0ha8tzcrzyhnz964qx0572h5vfptpfye8a3ug2sxpkcz329nugzuknzd", receivesOnNetwork: true, noTransparentReceiver: true },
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
      night: UNSET, xmr: UNSET, zec: UNSET,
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

export function readyAddress(coin: Coin, entry: unknown): string | null {
  if (!object(entry) || entry.receivesOnNetwork !== true || typeof entry.address !== "string"
    || entry.address === UNSET || !/^[A-Za-z0-9]{1,256}$/.test(entry.address)) return null;
  if (coin.id === "algo" && entry.optedInToUsdc !== true) return null;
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
