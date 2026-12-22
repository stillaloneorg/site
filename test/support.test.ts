/// <reference types="vite/client" />

import { jsx } from "hono/jsx";
import { describe, expect, it, vi } from "vitest";
import { app } from "../src/index";
import { Shell } from "../src/design/shell";
import { utc } from "../src/pages/status";
import { countingDb, origin, signedInPerson, testEnv } from "./helpers/sign-in";
import supportCss from "../public/assets/support/v2/support.css?raw";
import {
  coins, hosts, rails, railsFor, readyAddress, readyLink, readyRails, UNSET,
  type AddressEntry, type Hosts, type Rails,
} from "../src/support/rails";
import source from "../src/support/rails.ts?raw";
import {
  GiveMoney, giftReturned, latestSupporters, RecordsDraft, recordsMail, ReturnNotice,
  SupportersList, Underwrite, underwriteMail, underwriteSubjects,
} from "../src/support/money";
import { supporters, type Supporter } from "../src/support/supporters";

const testHosts: Hosts = {
  stripe: ["pay.example"],
  patreon: ["give.example", "www.give.example"],
  buymeacoffee: ["coffee.example"],
};
const stripe = { url: "https://pay.example/once", donorTypesAmount: true } as const;
const patreon = { url: "https://www.give.example/project", projectPage: true } as const;
const buymeacoffee = { url: "https://coffee.example/project", projectPage: true } as const;
const btc: AddressEntry = { address: "TESTBTC0000000000000000000000001", receivesOnNetwork: true };
const zec: AddressEntry = { address: "zs1testtesttesttest0000000000000000", receivesOnNetwork: true, noTransparentReceiver: true };
const networksSprite = "/assets/support/marks/v3/networks.svg";
const cryptoWarning = "Crypto gifts are one-off and cannot be refunded. On most of these networks anyone can see every gift; Monero hides amounts.";

function allUnset(): Rails {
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

function withRails(patch: Partial<Omit<Rails, "addresses">> & { addresses?: Partial<Rails["addresses"]> }): Rails {
  const empty = allUnset();
  return { ...empty, ...patch, addresses: { ...empty.addresses, ...patch.addresses } };
}

function render(r: Rails) {
  return jsx(GiveMoney, { rails: r, hosts: testHosts }).toString();
}

function decode(s: string) {
  return s.replaceAll("&#39;", "'").replaceAll("&quot;", '"')
    .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
}

// Use the Workers HTML parser, including for boolean input attributes and nested link text.
async function elements(html: string, selector: string) {
  const matches: { tag: string; attrs: Record<string, string>; text: string }[] = [];
  await new HTMLRewriter().on(selector, {
    element(el) {
      matches.push({ tag: el.tagName, attrs: Object.fromEntries(Array.from(el.attributes, ([name, value]) => [name, decode(value)])), text: "" });
    },
    text(chunk) { matches[matches.length - 1].text += chunk.text; },
  }).transform(new Response(html)).text();
  for (const match of matches) match.text = decode(match.text);
  return matches;
}

async function text(html: string) {
  return (await elements(`<div id="test-text">${html}</div>`, "#test-text"))[0].text;
}

function mailParams(href: string) {
  return new URL(href).searchParams;
}

function values(r: Rails) {
  return [r.stripe, r.patreon, r.buymeacoffee, ...Object.values(r.addresses)];
}

function railsProblems(r: { staging: Rails; production: Rails }, h: Hosts): string[] {
  const problems: string[] = [];
  const setValues: string[][] = [];
  for (const environment of ["staging", "production"] as const) {
    const block = r[environment];
    if (values(block).length !== 12) problems.push(`${environment}: expected 12 entries`);
    const set: string[] = [];
    for (const key of ["stripe", "patreon", "buymeacoffee"] as const) {
      const entry = block[key];
      if (entry !== UNSET) {
        if (readyLink(entry, h[key], key === "stripe" ? "donorTypesAmount" : "projectPage") !== entry.url) {
          problems.push(`${environment}.${key}: invalid link`);
        }
        set.push(entry.url);
      }
    }
    for (const coin of coins) {
      const entry = block.addresses[coin.id];
      if (entry !== UNSET) {
        if (readyAddress(coin, entry) !== entry.address) problems.push(`${environment}.${coin.id}: invalid address`);
        set.push(entry.address);
      }
    }
    setValues.push(set);
  }
  for (const key of ["patreon", "buymeacoffee"] as const) {
    if (r.staging[key] !== UNSET) problems.push(`staging.${key}: must stay UNSET`);
  }
  for (const value of setValues[0].filter(value => setValues[1].includes(value))) {
    problems.push(`staging and production share a value: ${value}`);
  }
  return problems;
}

function supporterProblems(list: readonly Supporter[]): string[] {
  const problems: string[] = [];
  for (const [index, row] of list.entries()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) problems.push(`${index}: invalid date`);
    if (!["money", "documents", "knowledge", "time"].includes(row.help)) problems.push(`${index}: invalid help`);
    if (!(row.name === null || (typeof row.name === "string" && row.name.trim().length > 0 && !row.name.includes("@")))) {
      problems.push(`${index}: invalid name`);
    }
    if (!Object.keys(row).every(key => ["date", "name", "help", "crypto"].includes(key))) problems.push(`${index}: unexpected field`);
    if (row.crypto !== undefined) {
      if (row.crypto !== true) problems.push(`${index}: invalid crypto`);
      if (row.name !== null) problems.push(`${index}: crypto must be anonymous`);
    }
  }
  return problems;
}

describe("row 28: money surface", () => {
  it("Every rail unset", async () => {
    const html = await render(allUnset());
    expect(html).toBe('<div class="gp"><p class="give-closed">Giving is not open yet.</p></div>');
    expect(await text(html)).toBe("Giving is not open yet.");
    for (const absent of ["<input", "pv-panel", "coins", "<a"]) expect(html).not.toContain(absent);
  });

  it("One rail set", async () => {
    const html = await render(withRails({ buymeacoffee }));
    const links = await elements(html, ".gp-give");
    expect(links).toHaveLength(1);
    expect(links[0].text).toBe("Open our Buy Me a Coffee page (opens in a new tab)");
    expect(links[0].attrs).toMatchObject({ href: buymeacoffee.url, target: "_blank", rel: "noopener noreferrer" });
    expect((await elements(html, ".gp-pay > .pv-panel")).map(el => el.attrs.class)).toEqual(["pv-panel pv-buymeacoffee"]);
    for (const absent of ["<input", "<label", "Give once", "Open our Patreon", "Or send crypto"]) expect(html).not.toContain(absent);
  });

  it("Two providers set", async () => {
    const html = await render(withRails({ stripe, patreon }));
    expect((await elements(html, ".seg label")).map(el => el.text)).toEqual(["Stripe", "Patreon"]);
    expect(html).not.toContain("Buy Me a Coffee");
    expect((await elements(html, ".pv-stripe .gp-note"))[0].text).toBe("Card payments by Stripe. For a monthly gift, use Patreon.");
    const inputs = await elements(html, "input");
    expect(inputs).toHaveLength(2);
    expect(inputs[0].attrs).toHaveProperty("checked");
    expect(inputs[0].attrs.id).toBe("pv-stripe");
    expect(inputs[1].attrs).not.toHaveProperty("checked");
    expect(inputs[1].attrs.id).toBe("pv-patreon");
  });

  it("All three ready", async () => {
    const html = await render(withRails({ stripe, patreon, buymeacoffee }));
    const labels = await elements(html, ".seg label");
    expect(labels.map(el => el.text)).toEqual(["Stripe", "Patreon", "Buy Me a Coffee"]);
    expect(labels.map(el => el.attrs.for)).toEqual(["pv-stripe", "pv-patreon", "pv-buymeacoffee"]);
    const inputs = await elements(html, ".gp-pay > input");
    expect(inputs).toHaveLength(3);
    expect(inputs.map(el => el.attrs.name)).toEqual(["provider", "provider", "provider"]);
    expect(inputs.map(el => el.attrs["aria-label"])).toEqual(labels.map(el => el.text));
    expect(inputs.map(el => el.attrs.class)).toEqual(["pv-in pv-in-stripe", "pv-in pv-in-patreon", "pv-in pv-in-buymeacoffee"]);
    for (const input of inputs) expect(input.attrs).toMatchObject({ type: "radio", "aria-describedby": "pv-name" });
    expect(inputs.map(el => "checked" in el.attrs)).toEqual([true, false, false]);
    expect((await elements(html, "#pv-name"))[0].text).toBe("Giving provider");
    expect((await elements(html, ".seg"))[0].attrs).toMatchObject({ role: "presentation", "aria-hidden": "true" });
    expect((await elements(html, ".gp-pay > *")).map(el => el.tag)).toEqual(["p", "input", "input", "input", "div", "div", "div", "div"]);
    expect((await elements(html, ".gp-pay > .pv-panel")).map(el => el.attrs.class)).toEqual(["pv-panel pv-stripe", "pv-panel pv-patreon", "pv-panel pv-buymeacoffee"]);
    const stripeLink = (await elements(html, ".pv-stripe .gp-give"))[0];
    expect(stripeLink.text).toBe("Give once");
    expect(stripeLink.attrs.href).toBe(stripe.url);
    expect(stripeLink.attrs).not.toHaveProperty("target");
    const notes = await elements(html, ".pv-stripe .gp-note");
    expect(notes.map(el => el.text)).toEqual([
      "Card payments by Stripe. For a monthly gift, use Patreon or Buy Me a Coffee.",
      "If you are not sure a payment went through, write to firstcontact@stillalone.org before trying again.",
    ]);
    expect((await elements(html, ".pv-stripe .gp-note a"))[0].attrs.href).toBe("mailto:firstcontact@stillalone.org");
    expect((await elements(html, ".pv-patreon .pat-p"))[0].text).toBe("Already on Patreon? Give there, monthly or yearly. The tiers and what each one gives are on Patreon; what Still Alone publishes stays public for everyone.");
    expect((await elements(html, ".pv-buymeacoffee .pat-p"))[0].text).toBe("Already on Buy Me a Coffee? Give there, once or as a membership. The levels and what each one gives are on Buy Me a Coffee; what Still Alone publishes stays public for everyone.");
    for (const [key, url, button, note] of [
      ["patreon", patreon.url, "Open our Patreon", "Opens patreon.com in a new tab."],
      ["buymeacoffee", buymeacoffee.url, "Open our Buy Me a Coffee page", "Opens buymeacoffee.com in a new tab."],
    ]) {
      const link = (await elements(html, `.pv-${key} .gp-give`))[0];
      expect(link.text).toBe(`${button} (opens in a new tab)`);
      expect(link.attrs).toMatchObject({ href: url, target: "_blank", rel: "noopener noreferrer" });
      expect(await elements(html, `.pv-${key} .gp-give svg.ext`)).toHaveLength(1);
      expect((await elements(html, `.pv-${key} .gp-note`))[0].text).toBe(note);
    }
    for (const absent of ["Monthly", "One time", "portal", "$", "USD", "per month", "<script", "style="]) expect(html).not.toContain(absent);
  });

  it("The Stripe monthly sentence names only ready platforms", async () => {
    const two = await render(withRails({ stripe, buymeacoffee }));
    expect((await elements(two, ".pv-stripe .gp-note"))[0].text).toBe("Card payments by Stripe. For a monthly gift, use Buy Me a Coffee.");
    expect(two).not.toContain("Patreon");
    const one = await render(withRails({ stripe }));
    expect((await elements(one, ".pv-stripe .gp-note"))[0].text).toBe("Card payments by Stripe.");
    for (const absent of ["monthly", "<input", "<label", 'class="seg"']) expect(one).not.toContain(absent);
    expect(await elements(one, ".pv-panel")).toHaveLength(1);
    expect((await elements(one, ".gp-give"))[0].attrs.href).toBe(stripe.url);
  });

  it("A missing field or malformed value is refused", async () => {
    for (const url of ["http://www.give.example/p", "https://user@www.give.example/p"]) {
      const html = await render(withRails({
        stripe: { url: stripe.url } as Rails["stripe"],
        patreon: { url, projectPage: true },
        buymeacoffee: { url: "https://www.give.example/p", projectPage: true },
        addresses: {
          btc,
          eth: { address: "TEST ETH0000", receivesOnNetwork: true },
          zec: { ...zec, address: "t1testtest0000" },
        },
      }));
      expect(await elements(html, "li.coin")).toHaveLength(1);
      expect((await elements(html, ".coin-n"))[0].text).toBe("Bitcoin (BTC)");
      expect((await elements(html, "code.coin-a"))[0].text).toBe(btc.address);
      expect(await elements(html, ".pv-panel")).toHaveLength(0);
    }
    for (const bad of [UNSET, null, undefined, "https://pay.example/once", {}, { ...stripe, donorTypesAmount: "true" }, { ...stripe, donorTypesAmount: false }, { ...stripe, url: 42 }, { ...stripe, url: "not a URL" }, { ...stripe, url: "https://:test@pay.example/once" }]) {
      expect(readyLink(bad, testHosts.stripe, "donorTypesAmount")).toBeNull();
    }
    expect(readyLink({ url: patreon.url }, testHosts.patreon, "projectPage")).toBeNull();
    for (const bad of [UNSET, null, undefined, {}, { address: btc.address }, { ...btc, receivesOnNetwork: "true" }, { ...btc, address: 42 }]) {
      expect(readyAddress(coins[0], bad)).toBeNull();
    }
  });

  it("A look-alike host is refused", async () => {
    for (const url of [
      "https://give.example.net/p", "https://xgive.example/p", "https://give.example:8443/p",
      "https:www.give.example/p", "https://www.give.example:443/p", "https://WWW.GIVE.EXAMPLE/p", " https://www.give.example/p",
    ]) {
      const html = await render(withRails({ patreon: { url, projectPage: true }, addresses: { btc } }));
      expect(html).not.toContain("Open our Patreon");
      expect(await elements(html, ".pv-panel")).toHaveLength(0);
      expect(await elements(html, "li.coin")).toHaveLength(1);
      expect((await elements(html, "code.coin-a"))[0].text).toBe(btc.address);
    }
    const html = await render(withRails({ patreon: { url: "https://www.give.example/p", projectPage: true } }));
    expect((await elements(html, ".gp-give"))[0].attrs.href).toBe("https://www.give.example/p");
    expect(html).toContain("Open our Patreon");
    expect(readyLink({ url: "https://give.example/p", projectPage: true }, ["GIVE.EXAMPLE"], "projectPage")).toBe("https://give.example/p");
  });

  it("Address checks", async () => {
    for (const address of ["TESTÉ0", "T".repeat(257), ""]) {
      const html = await render(withRails({ addresses: { btc: { ...btc, address } } }));
      expect(await elements(html, "li.coin")).toHaveLength(0);
      expect(await text(html)).toBe("Giving is not open yet.");
    }
    const long = "T".repeat(256);
    expect((await elements(await render(withRails({ addresses: { btc: { ...btc, address: long } } })), "code.coin-a"))[0].text).toBe(long);
    for (const address of [zec.address, "u1testtesttesttest0000000000000000"]) {
      const html = await render(withRails({ addresses: { zec: { ...zec, address } } }));
      expect((await elements(html, "code.coin-a"))[0].text).toBe(address);
    }
    // The placeholder itself is letters only; a flag set beside it must not print it.
    expect(readyAddress(coins[0], { address: UNSET, receivesOnNetwork: true })).toBeNull();
    const placeholder = await render(withRails({ addresses: { btc: { address: UNSET, receivesOnNetwork: true } } }));
    expect(await text(placeholder)).toBe("Giving is not open yet.");
    const unverified = await render(withRails({ addresses: { zec: { address: zec.address, receivesOnNetwork: true } } }));
    expect(await elements(unverified, "li.coin")).toHaveLength(0);
    // The ALGO row also offers USDC, which an Algorand address receives only after opting in.
    const algo: AddressEntry = { address: "TESTALGO0000", receivesOnNetwork: true };
    const noOptIn = await render(withRails({ addresses: { algo } }));
    expect(await elements(noOptIn, "li.coin")).toHaveLength(0);
    const optedIn = await render(withRails({ addresses: { algo: { ...algo, optedInToUsdc: true } } }));
    expect((await elements(optedIn, "code.coin-a"))[0].text).toBe(algo.address);
  });

  it("A ready row shows its own text", async () => {
    const html = await render(withRails({ addresses: { btc } }));
    expect(await elements(html, "li.coin")).toHaveLength(1);
    expect((await elements(html, "code.coin-a"))[0].text).toBe(btc.address);
    expect((await elements(html, ".coin-n"))[0].text).toBe("Bitcoin (BTC)");
    expect((await elements(html, ".coin-net"))[0].text).toBe("Send only BTC on the Bitcoin network.");
    expect((await elements(html, ".cry > .gp-line"))[0].text).toBe(cryptoWarning);
    expect(html.indexOf(cryptoWarning)).toBeLessThan(html.indexOf('<ul class="coins">'));
    expect((await elements(html, "details.cry > summary.cry-t .cry-or"))[0].text).toBe("Or send crypto");
    expect((await elements(html, "summary.cry-t .cry-nets"))[0].attrs).toMatchObject({ role: "img", "aria-label": "Bitcoin: 1 network" });
    expect((await elements(html, "summary.cry-t svg.cry-m use")).map(el => el.attrs.href)).toEqual([`${networksSprite}#btc`]);
    expect((await elements(html, "svg.coin-g use")).map(el => el.attrs.href)).toEqual([`${networksSprite}#btc`]);
    for (const el of await elements(html, ".coin-g, .coin-g *")) {
      for (const attr of ["fill", "stroke", "style"]) expect(el.attrs).not.toHaveProperty(attr);
    }
    for (const absent of ["data-private", "Copy", "QR", "<button", "pv-panel"]) expect(html).not.toContain(absent);
  });

  it("Stablecoins ride on their network's native row", async () => {
    const html = await render(withRails({ addresses: {
      eth: { address: "TESTETH0000", receivesOnNetwork: true },
      algo: { address: "TESTALGO0000", receivesOnNetwork: true, optedInToUsdc: true },
    } }));
    expect(await elements(html, "li.coin")).toHaveLength(2);
    expect((await elements(html, ".coin-net")).map(el => el.text)).toEqual([
      "Send only ETH, USDC or USDT on Ethereum mainnet, not a layer-2 network.",
      "Also accepts USDC and USDT.",
      "Send only ALGO or USDC on the Algorand network.",
      "Also accepts USDC.",
    ]);
    const marks = await elements(html, "svg.coin-mk");
    expect(marks.map(el => [el.attrs.role, el.attrs["aria-label"]])).toEqual([["img", "USDC"], ["img", "USDT"], ["img", "USDC"]]);
    expect((await elements(html, "svg.coin-mk use")).map(el => el.attrs.href)).toEqual([
      "/assets/support/marks/v1/stablecoins.svg#usdc", "/assets/support/marks/v1/stablecoins.svg#usdt",
      "/assets/support/marks/v1/stablecoins.svg#usdc",
    ]);
    for (const el of await elements(html, ".coin-mk, .coin-mk *")) {
      for (const attr of ["fill", "stroke", "style"]) expect(el.attrs).not.toHaveProperty(attr);
    }
    const all = allUnset();
    const addresses = coins.map((coin, index) => `${coin.id === "zec" ? "zs1" : "TEST"}COIN${index}0000`);
    for (const [index, coin] of coins.entries()) all.addresses[coin.id] = {
      address: addresses[index], receivesOnNetwork: true,
      ...(coin.id === "zec" ? { noTransparentReceiver: true as const } : {}),
      ...(coin.id === "algo" ? { optedInToUsdc: true as const } : {}),
    };
    const full = await render(all);
    expect(await elements(full, "li.coin")).toHaveLength(9);
    // Nine rows on eight networks: ADA and NIGHT share Cardano.
    expect((await elements(full, ".cry-nets"))[0].attrs["aria-label"]).toBe("Bitcoin, Ethereum, Solana, Algorand, Sui, Cardano, Monero, Zcash: 8 networks");
    expect((await elements(html, ".cry-nets"))[0].attrs["aria-label"]).toBe("Ethereum, Algorand: 2 networks");
    // An independent list catches changes to the source order and network words too.
    const expected = [
      ["Send only BTC on the Bitcoin network."],
      ["Send only ETH, USDC or USDT on Ethereum mainnet, not a layer-2 network.", "Also accepts USDC and USDT."],
      ["Send only SOL, USDC or USDT on the Solana network.", "Also accepts USDC and USDT."],
      ["Send only ALGO or USDC on the Algorand network.", "Also accepts USDC."],
      ["Send only SUI or USDC on the Sui network.", "Also accepts USDC."],
      ["Send only ADA on the Cardano network."],
      ["Send only NIGHT on the Cardano network."],
      ["Send only XMR on the Monero network."],
      ["Send only ZEC on the Zcash network."],
    ];
    expect((await elements(full, ".coin-net")).map(el => el.text)).toEqual(expected.flat());
    const coinRows = await elements(full, "li.coin");
    for (const [index, row] of coinRows.entries()) {
      expect(row.text).toContain(addresses[index]);
      for (const line of expected[index]) expect(row.text).toContain(line);
    }
    // USDT only where Tether issues it natively: Ethereum and Solana.
    expect((await elements(full, "svg.coin-mk")).map(el => el.attrs["aria-label"])).toEqual(["USDC", "USDT", "USDC", "USDT", "USDC", "USDC"]);
    expect(readyRails(all, testHosts).coins.map(({ coin }) => coin.id)).toEqual(coins.map(coin => coin.id));
    const rows = await elements(full, ".coin-n");
    expect(rows.map(el => el.text)).toEqual([
      "Bitcoin (BTC)", "Ethereum (ETH)", "Solana (SOL)", "Algorand (ALGO)", "Sui (SUI)", "Cardano (ADA)", "Midnight (NIGHT)", "Monero (XMR)", "Zcash (ZEC)",
    ]);
    const glyphs = await elements(full, "svg.coin-g");
    expect(glyphs).toHaveLength(9);
    // Every row's mark comes from the one network sprite; the row's name says what it is, so the mark is hidden.
    for (const glyph of glyphs) expect(glyph.attrs).toMatchObject({ viewbox: "0 0 24 24", "aria-hidden": "true" });
    expect(glyphs.filter(el => el.attrs.role !== undefined || el.attrs["aria-label"] !== undefined)).toHaveLength(0);
    expect((await elements(full, "svg.coin-g use")).map(el => el.attrs.href)).toEqual(coins.map(coin => `${networksSprite}#${coin.id}`));
    expect(await elements(full, "svg.coin-g > :not(use)")).toHaveLength(0);
    for (const el of await elements(full, ".coin-g, .coin-g *")) {
      for (const attr of ["fill", "stroke", "style"]) expect(el.attrs).not.toHaveProperty(attr);
    }
  });

  it("The summary shows one labelled mark per ready network and stays closed", async () => {
    const html = await render(withRails({ addresses: {
      btc,
      sui: { address: "TESTSUI0000", receivesOnNetwork: true },
      ada: { address: "TESTADA0000", receivesOnNetwork: true },
      night: { address: "TESTNIGHT0000", receivesOnNetwork: true },
      zec,
    } }));
    const details = await elements(html, "details.cry");
    expect(details).toHaveLength(1);
    expect(details[0].attrs).not.toHaveProperty("open");
    // One mark per network, in the list's order; ADA and NIGHT share Cardano, so Cardano's mark shows once.
    const row = await elements(html, "details.cry > summary.cry-t .cry-nets");
    expect(row).toHaveLength(1);
    expect(row[0].attrs).toMatchObject({ role: "img", "aria-label": "Bitcoin, Sui, Cardano, Zcash: 4 networks" });
    const marks = await elements(html, "summary.cry-t svg.cry-m");
    expect(marks).toHaveLength(4);
    for (const mark of marks) expect(mark.attrs).toMatchObject({ viewbox: "0 0 24 24", "aria-hidden": "true" });
    expect((await elements(html, "summary.cry-t svg.cry-m use")).map(el => el.attrs.href)).toEqual(
      ["btc", "sui", "ada", "zec"].map(id => `${networksSprite}#${id}`));
    for (const el of await elements(html, ".cry-m, .cry-m *")) {
      for (const attr of ["fill", "stroke", "style"]) expect(el.attrs).not.toHaveProperty(attr);
    }
    // NIGHT alone counts as the Cardano network and shows Cardano's mark.
    const night = await render(withRails({ addresses: { night: { address: "TESTNIGHT0000", receivesOnNetwork: true } } }));
    expect((await elements(night, ".cry-nets"))[0].attrs["aria-label"]).toBe("Cardano: 1 network");
    expect((await elements(night, "summary svg use")).map(el => el.attrs.href)).toEqual([`${networksSprite}#ada`]);
    expect((await elements(night, "svg.coin-g use")).map(el => el.attrs.href)).toEqual([`${networksSprite}#night`]);
    // No address, no section and no marks.
    expect(await render(withRails({ stripe }))).not.toContain("cry-m");
  });

  it("The network marks are one colour, one symbol per coin, with the source pinned", () => {
    const marks = Object.values(import.meta.glob<string>("../public/assets/support/marks/v3/networks.svg", { query: "?raw", import: "default", eager: true }))[0];
    expect(marks.match(/<symbol id="([a-z]+)"/g)).toEqual(coins.map(coin => `<symbol id="${coin.id}"`));
    expect(marks).toContain("simple-icons@16.41.0");
    // Monero's mark is CC BY-SA 4.0: the credit names the licence by its URI.
    expect(marks).toContain("https://creativecommons.org/licenses/by-sa/4.0/");
    expect(marks).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(|fill="(?!none|currentColor)|stroke="(?!currentColor)|style=|<(?:image|script|style|use)\b|href=/i);
    expect(new TextEncoder().encode(marks).byteLength).toBeLessThan(12288);
  });

  it("The stablecoin marks are one colour", () => {
    const marks = Object.values(import.meta.glob<string>("../public/assets/support/marks/v1/stablecoins.svg", { query: "?raw", import: "default", eager: true }))[0];
    expect(marks).toContain('<symbol id="usdc"');
    expect(marks).toContain('<symbol id="usdt"');
    expect(marks).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(|fill="(?!none|currentColor)|stroke="(?!currentColor)/i);
  });

  it("The Algorand and Midnight marks are one colour", () => {
    const marks = Object.values(import.meta.glob<string>("../public/assets/support/marks/v2/networks.svg", { query: "?raw", import: "default", eager: true }))[0];
    expect(marks).toContain('<symbol id="algo"');
    expect(marks).toContain('<symbol id="night"');
    expect(marks).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(|fill="(?!none|currentColor)|stroke="(?!currentColor)/i);
  });

  it("The shipped file is consistent", () => {
    expect(railsProblems(rails, hosts)).toEqual([]);
    for (const entry of values(rails.staging)) expect(entry).toBe(UNSET);
    expect(rails.production.addresses.night).toBe(UNSET);
    expect(hosts).toEqual({ stripe: ["buy.stripe.com"], patreon: ["patreon.com", "www.patreon.com"], buymeacoffee: ["buymeacoffee.com"] });
    expect(source.match(/PLACEHOLDER — UNSET/g)).toHaveLength(13);
    expect(railsProblems({ staging: allUnset(), production: withRails({ stripe: { url: "https://pay.example/x", donorTypesAmount: true } }) }, hosts))
      .toEqual(["production.stripe: invalid link"]);
    expect(railsProblems({ staging: withRails({ addresses: { btc } }), production: withRails({ addresses: { btc } }) }, hosts))
      .toEqual([`staging and production share a value: ${btc.address}`]);
    expect(railsProblems({ staging: withRails({ patreon: { url: "https://www.give.example/project", projectPage: true } }), production: allUnset() }, testHosts))
      .toEqual(["staging.patreon: must stay UNSET"]);
  });

  it("Production's three links and eight addresses are ready, NIGHT is hidden and staging stays empty", () => {
    const production: Record<string, string> = {
      btc: "bc1qqxxmjfm08rt62707e225uptr57dhdd85fvhfwz",
      eth: "0x5e3da484Fc9dE89ebB0730CD40D9Ff4E8f0D9B79",
      sol: "HE4BwtFUJBuf2XJt3hkXjA1PpHNJr2kPuHbrzrJYFht3",
      algo: "EE6JHRTIIPUY4QYQQRIV673KOMVHO6YX7WP63SCHGOL2TUALGSS5TXM4HY",
      sui: "0xef0dd671e733a1824ccd6c621b929bae7722d439444e7ff32fe027e80856cd9e",
      ada: "addr1qy7t77sq8e207dnw3prl59gzc4fkfx2djs6jhsujteq0fd3uhaaqq0j5lumxazz8lg2s932nvjv5m9p490peyhjq7jmq40cup4",
      xmr: "41o6ciheheEhDDAtTqiymdFK2kvVPgdFjBNg4dLj3uGULEXiMArhs76TkkZwkdGS6X1xZP5ZBHnBUVG3jpTMtygsBwxkzVT",
      zec: "u1zugunvt85twh65d4jqw7jekr85jr6jezxcsxyz3f3vwh0mgtzh3jpel7m3tkaquj520yu27vww2zcc8xs47h02dtsudqne3jcpv8tt9hvafez5hmudeuz7qs0ha8tzcrzyhnz964qx0572h5vfptpfye8a3ug2sxpkcz329nugzuknzd",
    };
    expect(readyRails(rails.production, hosts)).toEqual({
      stripe: "https://buy.stripe.com/8x228s2qv19t1C0fvMbAs00",
      patreon: "https://www.patreon.com/stillaloneorg",
      buymeacoffee: "https://buymeacoffee.com/stillaloneorg",
      coins: coins.filter(coin => coin.id !== "night").map(coin => ({ coin, address: production[coin.id] })),
    });
    expect(readyRails(rails.staging, hosts)).toEqual({ stripe: null, patreon: null, buymeacoffee: null, coins: [] });
    for (const key of ["stripe", "patreon", "buymeacoffee"] as const) expect(rails.staging[key]).toBe(UNSET);
  });

  it("railsFor selects only the named environment", () => {
    expect(railsFor("production")).toBe(rails.production);
    expect(railsFor("staging")).toBe(rails.staging);
    for (const environment of ["", "preview", undefined]) {
      expect(railsFor(environment)).toEqual(allUnset());
      expect(railsFor(environment)).not.toBe(rails.production);
      expect(railsFor(environment)).not.toBe(rails.staging);
      for (const entry of values(railsFor(environment))) expect(entry).toBe(UNSET);
    }
  });

  it("Return notice asserts no payment", async () => {
    expect(giftReturned("thanks")).toBe(true);
    for (const value of [undefined, "THANKS", "thanks ", "paid"]) expect(giftReturned(value)).toBe(false);
    const html = await jsx(ReturnNotice, {}).toString();
    const words = await text(html);
    expect(words).toBe("Thank you. If you are not sure your payment went through, write to firstcontact@stillalone.org before trying again.");
    expect(words).not.toMatch(/received|receipt|charged|paid|success/i);
    expect((await elements(html, "a"))[0].attrs.href).toBe("mailto:firstcontact@stillalone.org");
    expect(await elements(html, ".tnote p")).toHaveLength(1);
  });

  it("The chosen subject reaches the draft", async () => {
    const html = await jsx(Underwrite, {}).toString();
    const links = await elements(html, ".uw-links a");
    expect(underwriteSubjects).toEqual(["the timeline", "the map", "the search", "one country's archive"]);
    expect(links.map(el => el.text)).toEqual([
      "Write to the founder about the timeline",
      "Write to the founder about the map",
      "Write to the founder about the search",
      "Write to the founder about one country's archive",
    ]);
    expect(links.map(el => mailParams(el.attrs.href).get("subject"))).toEqual([
      "Underwrite a build: the timeline",
      "Underwrite a build: the map",
      "Underwrite a build: the search",
      "Underwrite a build: one country's archive",
    ]);
    expect(links).toHaveLength(4);
    for (const [index, subject] of underwriteSubjects.entries()) {
      const href = links[index].attrs.href;
      expect(href).toMatch(/^mailto:firstcontact@stillalone\.org\?/);
      expect(mailParams(href).get("subject")).toBe(`Underwrite a build: ${subject}`);
      expect(mailParams(href).get("body")).toBe(`I would like to talk about underwriting ${subject}.\n\nWho I am:\nWhat I would fund:\nHow to reach me:\n`);
      expect(href.replaceAll("&amp;", "&")).toBe(underwriteMail(subject));
    }
    expect(links[1].text).toBe("Write to the founder about the map");
    expect(mailParams(links[1].attrs.href).get("subject")).toBe("Underwrite a build: the map");
    expect(mailParams(links[1].attrs.href).get("body")).toContain("the map");
    expect((await elements(html, "details.uw"))[0].attrs.id).toBe("underwrite");
    expect((await elements(html, "summary.major"))[0].text).toBe("Discuss a major gift");
    expect((await elements(html, "h3"))[0].text).toBe("Underwrite a build");
    expect(await elements(html, "details.uw > .uw-p > h3")).toHaveLength(1);
    expect(await elements(html, "details.uw > .uw-p > .uw-links")).toHaveLength(1);
    expect((await elements(html, ".uw-p > p"))[0].text).toBe("Fund one of the three tools, or one country’s archive, in full. We write down what the money does and publish the agreement before any wire.");
    expect(html).not.toMatch(/IBAN|SWIFT|account number|bank/i);
    const records = await jsx(RecordsDraft, {}).toString();
    const recordLinks = await elements(records, "a");
    expect(recordLinks).toHaveLength(1);
    expect(recordLinks[0].text).toBe("Tell us what you have");
    const href = recordLinks[0].attrs.href;
    expect(href).toMatch(/^mailto:firstcontact@stillalone\.org\?/);
    expect(href.replaceAll("&amp;", "&")).toBe(recordsMail);
    expect(mailParams(href).get("subject")).toBe("Records for Still Alone");
    expect(mailParams(href).get("body")).toBe("Reference, or where the files are:\nRights (public domain, or mine to give):\nHow to reach me:\n");
  });

  it("Empty at first", async () => {
    const html = await jsx(SupportersList, { list: supporters }).toString();
    expect(await text(html)).toBe("No supporters listed yet.");
    expect(html).toBe('<p class="led-empty">No supporters listed yet.</p>');
    expect(html).not.toContain("<table");
  });

  it("Order and anonymity", async () => {
    const list: Supporter[] = [
      { date: "2026-12-01", name: "Test Person One", help: "money" },
      { date: "2026-12-01", name: null, help: "money", crypto: true },
      { date: "2026-12-03", name: "Test Archive Two", help: "documents" },
    ];
    const html = await jsx(SupportersList, { list }).toString();
    expect(await elements(html, ".ledger table")).toHaveLength(1);
    const headers = await elements(html, "thead th");
    expect(headers.map(el => el.text)).toEqual(["Date", "Name", "How they helped"]);
    for (const header of headers) expect(header.attrs.scope).toBe("col");
    expect(await elements(html, "tbody tr")).toHaveLength(3);
    expect((await elements(html, "tbody .d")).map(el => el.text)).toEqual(list.map(row => row.date));
    const names = await elements(html, "tbody .who");
    expect(names.map(el => el.text)).toEqual(["Test Person One", "anonymous · crypto", "Test Archive Two"]);
    expect(names.map(el => el.attrs.class)).toEqual(["who", "who anon", "who"]);
    expect((await elements(html, "tbody .how")).map(el => el.text)).toEqual(["money", "money", "documents"]);
    expect(await elements(html, "tbody .how i")).toHaveLength(3);
    expect(await elements(html, "tbody td")).toHaveLength(9);
    expect(html).not.toMatch(/@|\$|USD|Stripe|Patreon|Buy Me a Coffee|tier/);
    const four: Supporter[] = [...list, { date: "2026-12-04", name: null, help: "time" }];
    expect(latestSupporters(four)).toEqual(four.slice(1));
    expect(latestSupporters([])).toEqual([]);
    expect(four).toEqual([...list, { date: "2026-12-04", name: null, help: "time" }]);
    const anonymous = await jsx(SupportersList, { list: [four[3]] }).toString();
    expect((await elements(anonymous, ".who"))[0].text).toBe("anonymous");
    // Extra input fields cannot leak through a later rendering refactor.
    const privateRow = { ...list[0], email: "TESTPRIVATE", amount: "TESTAMOUNT", platform: "TESTPLATFORM", reference: "TESTREFERENCE", handle: "TESTHANDLE", customerId: "TESTCUSTOMER" };
    const clean = await jsx(SupportersList, { list: [privateRow] }).toString();
    expect(clean).not.toMatch(/TESTPRIVATE|TESTAMOUNT|TESTPLATFORM|TESTREFERENCE|TESTHANDLE|TESTCUSTOMER/);
  });

  it("The shipped supporters rows have only valid listing values", () => {
    expect(supporterProblems(supporters)).toEqual([]);
    const row: Supporter = { date: "2026-12-05", name: null, help: "money" };
    expect(supporterProblems([{ ...row, date: "2026-1-5" }])).toEqual(["0: invalid date"]);
    expect(supporterProblems([{ ...row, name: "@someone" }])).toEqual(["0: invalid name"]);
    expect(supporterProblems([{ ...row, name: "" }])).toEqual(["0: invalid name"]);
    expect(supporterProblems([{ ...row, help: "cash" } as unknown as Supporter])).toEqual(["0: invalid help"]);
  });
});

// Route assertions use the real middleware, shell, compiled rails and totals reader.
function mainOf(html: string) {
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
  expect(main).toBeDefined();
  return main!;
}

function sectionOf(html: string, id: string) {
  const section = html.match(new RegExp(`<section\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)<\\/section>`))?.[1];
  expect(section, id).toBeDefined();
  return section!;
}

async function supportPage(env = testEnv(), path = "/support", cookie?: string) {
  const response = await app.request(origin + path, cookie ? { headers: { Cookie: cookie } } : undefined, env);
  expect(response.status, path).toBe(200);
  return { response, html: await response.text() };
}

const compact = (s: string) => s.replace(/\s+/g, " ").trim();
const watch = "https://www.youtube.com/watch?v=qvFXCYx2BhQ";
const returnWords = "Thank you. If you are not sure your payment went through, write to firstcontact@stillalone.org before trying again.";

describe("row 28: Support page", () => {
  it("The page answers in order", async () => {
    const env = testEnv();
    const { cookie } = await signedInPerson(env);
    const headings = [
      "Help build the three tools this subject has never had: one timeline, one map, one search.",
      "What one page could open.", "Why keep looking?", "Give to the archive.",
      "Do you have pages we don’t?", "Give an evening.", "What money never buys",
      "Supporters, in order of arrival",
    ];
    for (const session of [undefined, cookie]) {
      const { response, html } = await supportPage(env, "/support", session);
      expect(response.headers.get("Cache-Control")).toBe(session ? "private, no-store" : "private, no-cache");
      const current = await elements(html, 'header a[aria-current="page"]');
      expect(current.length).toBeGreaterThan(0);
      for (const link of current) expect([link.text, link.attrs.href]).toEqual(["Support", "/support"]);
      const main = mainOf(html);
      expect((await elements(main, "h1, h2")).map(el => el.text)).toEqual(headings);
      for (const id of ["give", "missing", "time", "underwrite"]) expect(await elements(main, `[id="${id}"]`)).toHaveLength(1);
      expect((await elements(main, ".card h3")).map(el => el.text)).toEqual(["Documents", "Archivists", "Translators", "Scientists with data"]);
      expect((await elements(main, ".next li")).map(el => compact(el.text))).toEqual([
        "We check where it comes from.", "We check that it may be published.",
        "It is read twice, like everything else. Your name goes in the record if you want it.",
      ]);
      expect((await elements(main, ".never li")).map(el => compact(el.text))).toEqual([
        "01No influence on results.", "02No early access to data.", "03No place in the rankings.", "04No order on this page.",
      ]);
      expect(compact(await text(main))).toContain("We do not accept classified material, or files with private details that were never released.");
      expect((await elements(main, "#give .gp-line"))[0].text).toBe("Still Alone has no company of its own; gifts are received by the founder's company in Brazil and spent only on the project.");
    }
  });

  it("The film", async () => {
    const { html } = await supportPage();
    const main = mainOf(html);
    expect((await elements(main, ".film-play"))[0].attrs.href).toBe(watch);
    expect(await elements(html, "iframe")).toHaveLength(0);
    for (const el of await elements(html, "[src]")) {
      expect(new URL(el.attrs.src, origin).hostname).not.toMatch(/(^|\.)(?:youtube\.com|ytimg\.com|youtube-nocookie\.com)$/);
    }
    expect((await elements(main, ".sb-support a")).map(el => [el.text, el.attrs.href])).toEqual([["Support this", "#give"]]);
    expect((await elements(main, ".zero-line"))[0].text).toBe("0 aliens confirmed. We publish that too.");
  });

  it("Every rail unset", async () => {
    const main = mainOf((await supportPage()).html);
    expect((await elements(main, "#give .gp"))[0].text).toBe("Giving is not open yet.");
    expect(await elements(main, 'input[type="radio"]')).toHaveLength(0);
    expect(await text(main)).not.toContain("Or send crypto");
    const links = await elements(main, "[href]");
    expect(links.length).toBeGreaterThan(0);
    for (const { attrs: { href } } of links) {
      expect(href === watch || /^\/(?!\/)|^#|^mailto:firstcontact@stillalone\.org(?:\?|$)/.test(href), href).toBe(true);
    }
  });

  it("No third party on first render", async () => {
    const { html } = await supportPage();
    for (const el of await elements(html, "script[src], link, img, source, iframe")) {
      const urls = [el.attrs.src, el.attrs.href];
      if (el.attrs.srcset) urls.push(...el.attrs.srcset.split(",").map(item => item.trim().split(/\s+/)[0]));
      for (const url of urls.filter((url): url is string => url !== undefined)) expect(new URL(url, origin).origin).toBe(origin);
    }
    const scripts = await elements(html, "script");
    expect(scripts).toHaveLength(3);
    expect(scripts.filter(el => el.attrs.src).map(el => el.attrs.src)).toEqual(["/assets/static-pages/v1/pages.js"]);
    const shell = await jsx(Shell, { title: "Support", theme: "light" }).toString();
    expect(scripts.filter(el => !el.attrs.src && el.attrs.type !== "application/ld+json").map(el => el.text)).toEqual((await elements(shell, "script")).map(el => el.text));
    expect((await elements(html, 'link[rel="stylesheet"]')).map(el => el.attrs.href)).toContain("/assets/support/v2/support.css");
    expect(html).not.toMatch(/stripe\.com|patreon\.com|buymeacoffee\.com/i);
  });

  it("No request parameter chooses a destination, amount or currency", async () => {
    const { html } = await supportPage(testEnv(), "/support?gift=thanks&url=https%3A%2F%2Fpay.example%2Fx&amount=5&currency=EUR&stripe=https%3A%2F%2Fpay.example%2Fy&to=TESTADDR123");
    expect(compact(await text(mainOf(html)))).toContain("Giving is not open yet.");
    for (const absent of ["pay.example", "TESTADDR123", "EUR", "amount"]) expect(html).not.toContain(absent);
  });

  it("A forged return records nothing", async () => {
    const env = testEnv();
    const counts = async () => Promise.all(["events", "ledger"].map(table => env.DB.prepare(`SELECT count(*) AS n FROM ${table}`).first<number>("n")));
    const before = await counts();
    const spies = ["log", "info", "warn", "error"].map(method => vi.spyOn(console, method as "log" | "info" | "warn" | "error").mockImplementation(() => {}));
    try {
      for (let visit = 0; visit < 3; visit++) {
        const { db, count } = countingDb(env.DB);
        const response = await app.request(origin + "/support?gift=thanks", visit === 2 ? { headers: { "Cache-Control": "no-cache" } } : undefined, { ...env, DB: db });
        expect(response.status).toBe(200);
        const html = await response.text();
        const main = mainOf(html);
        const notices = await elements(main, ".tnote");
        expect(notices).toHaveLength(1);
        expect(compact(notices[0].text)).toBe(returnWords);
        // Stripe lands the donor at the top: the notice comes before the hero, so before Give money too.
        expect(main.indexOf('class="tnote')).toBeGreaterThan(-1);
        expect(main.indexOf('class="tnote')).toBeLessThan(main.indexOf('class="sb-hero'));
        expect(count()).toBe(1);
        expect(await counts()).toEqual(before);
      }
      for (const path of ["/support?gift=paid", "/support"]) {
        const { html } = await supportPage(env, path);
        expect(await elements(mainOf(html), ".tnote")).toHaveLength(0);
        expect(await text(mainOf(html))).not.toContain(returnWords);
      }
      expect(await counts()).toEqual(before);
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });

  it("The gift return keeps the session as it was", async () => {
    const env = testEnv();
    const { person, cookie } = await signedInPerson(env);
    const old = Math.floor(Date.now() / 1000) - 3601;
    await env.DB.prepare("UPDATE sessions SET last_seen = ? WHERE person = ?").bind(old, person).run();
    const lastSeen = () => env.DB.prepare("SELECT last_seen FROM sessions WHERE person = ?").bind(person).first<number>("last_seen");
    const renewed = (response: Response) => response.headers.getSetCookie().some(line => line.startsWith("__Host-sa_session="));
    const back = await supportPage(env, "/support?gift=thanks", cookie);
    expect(back.response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(renewed(back.response)).toBe(false);
    expect(await lastSeen()).toBe(old);
    // Hono answers HEAD with the GET handler, so a HEAD return stores nothing either.
    const head = await app.request(origin + "/support?gift=thanks", { method: "HEAD", headers: { Cookie: cookie } }, env);
    expect(head.status).toBe(200);
    expect(renewed(head)).toBe(false);
    expect(await lastSeen()).toBe(old);
    const plain = await supportPage(env, "/support", cookie);
    expect(renewed(plain.response)).toBe(true);
    expect(await lastSeen()).toBeGreaterThan(old);
  });

  it("Zero and a gap differ", async () => {
    const env = testEnv();
    const asOf = 1796385600;
    async function publish(agents: number | null, lines: number | null, at: number | null = asOf) {
      await env.DB.prepare(`INSERT INTO totals (id, as_of, data) VALUES (1, ?, ?)
        ON CONFLICT(id) DO UPDATE SET as_of = excluded.as_of, data = excluded.data`)
        .bind(at, JSON.stringify({ agents_24h: agents, lines_waiting: lines })).run();
    }
    for (const [agents, lines, expected] of [
      [0, 0, ["0 agents in the last 24 h", "0 lines waiting for a person"]],
      [1, 1, ["1 agent in the last 24 h", "1 line waiting for a person"]],
      [2, 1234, ["2 agents in the last 24 h", "1,234 lines waiting for a person"]],
    ] as const) {
      await publish(agents, lines);
      const { html } = await supportPage(env);
      const linesShown = await elements(sectionOf(html, "time"), ".live-line");
      expect(linesShown.map(el => el.text)).toEqual(expected.map(line => `${line} · as of ${utc(asOf)}`));
      expect((await elements(sectionOf(html, "time"), ".live-line .mono")).map(el => el.text)).toEqual([` · as of ${utc(asOf)}`, ` · as of ${utc(asOf)}`]);
      expect((await elements(sectionOf(html, "time"), "a")).find(el => el.text === "Settle a line")?.attrs.href).toBe("/take-part#practice");
    }
    async function gap(db: D1Database) {
      const time = sectionOf((await supportPage({ ...env, DB: db })).html, "time");
      expect((await elements(time, ".live-line")).map(el => el.text)).toEqual(["Not available right now", "Not available right now"]);
      expect(await text(time)).not.toMatch(/\d/);
      expect(await elements(time, ".live-line .mono")).toHaveLength(0);
    }
    await env.DB.prepare("DELETE FROM totals").run();
    await gap(env.DB);
    await publish(0, 0);
    const prepare = vi.fn((sql: string) => {
      if (/\bFROM totals\b/i.test(sql)) throw new Error("fixture totals failure");
      return env.DB.prepare(sql);
    });
    await gap(new Proxy(env.DB, { get(target, key) { return key === "prepare" ? prepare : Reflect.get(target, key); } }));
    expect(prepare).toHaveBeenCalledTimes(1);
    // Missing individual values and a missing publication time also remain gaps.
    await publish(null, null);
    await gap(env.DB);
    // totals.as_of is NOT NULL, so supply this corrupt read through the database boundary.
    const noTime = new Proxy(env.DB, { get(target, key) {
      if (key !== "prepare") return Reflect.get(target, key);
      return (sql: string) => /\bFROM totals\b/i.test(sql)
        ? { first: async () => ({ as_of: null, data: '{"agents_24h":0,"lines_waiting":0}' }) }
        : target.prepare(sql);
    } });
    await gap(noTime);
  });

  it("Give time's targets", async () => {
    const env = testEnv();
    const time = sectionOf((await supportPage(env)).html, "time");
    expect((await elements(time, "a")).map(el => [el.text, el.attrs.href])).toEqual([
      ["Connect an agent", "/agent-setup"], ["Settle a line", "/take-part#practice"],
    ]);
    const signedOut = await app.request(origin + "/agent-setup", undefined, env);
    expect(signedOut.status).toBe(200);
    expect(await text(await signedOut.text())).toContain("Sign in to continue");
    const { cookie } = await signedInPerson(env);
    const signedIn = await app.request(origin + "/agent-setup", { headers: { Cookie: cookie } }, env);
    expect(signedIn.status).toBe(200);
    const setup = await signedIn.text();
    expect(await text(setup)).not.toContain("Sign in to continue");
    expect((await elements(setup, "h1"))[0].text).toBe("Agent setup");
    expect((await app.request(origin + "/take-part", undefined, env)).status).toBe(200);
  });

  it("No tier, price or catalogue figure", async () => {
    const { html } = await supportPage();
    const words = await text(mainOf(html));
    expect(words).not.toMatch(/\$|USD|\/month|per month|tier|676|56 countries|\+ 660|GEIPAN/i);
    expect(await elements(html, ".gaplist")).toHaveLength(0);
  });

  it("Each tool has wide and compact drawings with the same accessible label", async () => {
    const { html } = await supportPage();
    const drawings = await elements(mainOf(html), ".sb-draw svg");
    expect(drawings).toHaveLength(6);
    expect(new Set(drawings.map(el => el.attrs["aria-label"])).size).toBe(3);
    for (const row of ["rowT", "rowM", "rowS"]) {
      const pair = await elements(html, `#${row} .sb-draw svg`);
      expect(pair).toHaveLength(2);
      expect(pair.map(el => el.attrs.class)).toEqual(["d-wide", "d-compact"]);
      expect(pair.map(el => el.attrs.role)).toEqual(["img", "img"]);
      expect(pair[0].attrs["aria-label"]).toBeTruthy();
      expect(pair[1].attrs["aria-label"]).toBe(pair[0].attrs["aria-label"]);
    }
  });

  it("Screen reader text is visually hidden", () => {
    expect(supportCss).toMatch(/\.sr-only\s*\{[^}]*\bposition\s*:\s*absolute\b[^}]*\bclip\s*:\s*rect\(0,\s*0,\s*0,\s*0\)/);
  });

  it("Colour literals", async () => {
    const { html } = await supportPage();
    expect(await elements(mainOf(html), "[style]")).toHaveLength(0);
    const drawings = mainOf(html).match(/<svg\b[\s\S]*?<\/svg>/g) ?? [];
    expect(drawings.length).toBeGreaterThan(0);
    expect(new TextEncoder().encode(drawings.join("")).byteLength).toBeLessThan(30 * 1024);
    for (const svg of await elements(mainOf(html), "svg")) {
      expect(svg.attrs.viewbox ?? svg.attrs.viewBox).toBeDefined();
      expect(svg.attrs.width || svg.attrs.height).toBeDefined();
      expect(svg.attrs["aria-hidden"] === "true" || (svg.attrs.role === "img" && /illustration/i.test(svg.attrs["aria-label"] ?? ""))).toBe(true);
    }
    const coloured = await elements(html, "[fill], [stroke]");
    expect(coloured.length).toBeGreaterThan(0);
    for (const el of coloured) {
      for (const attr of ["fill", "stroke"]) if (el.attrs[attr] !== undefined) expect(["none", "currentColor"]).toContain(el.attrs[attr]);
    }
    for (const el of await elements(html, "*")) for (const value of Object.values(el.attrs)) expect(value).not.toContain("var(--");
  });

  it("Every same-origin link inside main answers", async () => {
    const env = testEnv();
    const main = mainOf((await supportPage(env)).html);
    const hrefs = [...new Set((await elements(main, "a[href]")).map(el => el.attrs.href))];
    expect(hrefs).toContain("/take-part#practice");
    for (const href of hrefs) {
      const target = new URL(href, origin + "/support");
      if (target.origin !== origin) continue;
      if (target.pathname === "/support" && target.hash) {
        expect(await elements(main, `[id="${decodeURIComponent(target.hash.slice(1))}"]`), href).toHaveLength(1);
      } else {
        const response = await app.request(origin + target.pathname + target.search, undefined, env);
        const body = await response.text();
        expect(response.status === 200 || (response.status === 401 && (await text(body)).includes("Sign in to continue")), href).toBe(true);
      }
    }
  });

  it("support.css", () => {
    expect(supportCss).not.toMatch(/#[\da-f]{3,8}\b|rgba?\(|hsla?\(/i);
    // Rules the review measured missing against the drawing (V1, V3, V7, V9, V11).
    for (const rule of [
      ".sb-cta{display:grid;grid-template-columns:repeat(2,minmax(0,max-content));gap:12px",
      '.eyebrow::after{content:"";width:40px;height:1px;background:var(--hair)}',
      ".gp-part+.gp-part{border-top:var(--rule)}",
      ".uw-links{display:flex;flex-wrap:wrap;gap:8px}",
      ".ledger{margin-top:32px;border-top:1.5px solid var(--text)}",
    ]) expect(supportCss).toContain(rule);
    expect(new TextEncoder().encode(supportCss).byteLength).toBeLessThan(11776);
  });
});
