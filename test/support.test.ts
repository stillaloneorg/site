/// <reference types="vite/client" />

import { jsx } from "hono/jsx";
import { describe, expect, it } from "vitest";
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
const cryptoWarning = "Crypto gifts are one-off and cannot be refunded. On most of these networks anyone can see every gift; Monero hides amounts.";

function allUnset(): Rails {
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
    if (values(block).length !== 16) problems.push(`${environment}: expected 16 entries`);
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
    const unverified = await render(withRails({ addresses: { zec: { address: zec.address, receivesOnNetwork: true } } }));
    expect(await elements(unverified, "li.coin")).toHaveLength(0);
    const usdc: AddressEntry = { address: "TESTUSDCALGORAND0000", receivesOnNetwork: true };
    const noOptIn = await render(withRails({ addresses: { "usdc-algorand": usdc } }));
    expect(await elements(noOptIn, "li.coin")).toHaveLength(0);
    const optedIn = await render(withRails({ addresses: { "usdc-algorand": { ...usdc, optedInToUsdc: true } } }));
    expect((await elements(optedIn, "code.coin-a"))[0].text).toBe(usdc.address);
  });

  it("A ready row shows its own text", async () => {
    const html = await render(withRails({ addresses: { btc } }));
    expect(await elements(html, "li.coin")).toHaveLength(1);
    expect((await elements(html, "code.coin-a"))[0].text).toBe(btc.address);
    expect((await elements(html, ".coin-n"))[0].text).toBe("Bitcoin (BTC)");
    expect((await elements(html, ".coin-net"))[0].text).toBe("Send only BTC on the Bitcoin network.");
    expect((await elements(html, ".cry > .gp-line"))[0].text).toBe(cryptoWarning);
    expect(html.indexOf(cryptoWarning)).toBeLessThan(html.indexOf('<ul class="coins">'));
    expect((await elements(html, "details.cry > summary.cry-t"))[0].text).toBe("Or send crypto");
    expect(html).toContain('<svg class="coin-g" viewBox="0 0 32 32" aria-hidden="true">');
    for (const el of await elements(html, ".coin-g, .coin-g *")) {
      for (const attr of ["fill", "stroke", "style"]) expect(el.attrs).not.toHaveProperty(attr);
    }
    for (const absent of ["data-private", "Copy", "QR", "<button", "pv-panel"]) expect(html).not.toContain(absent);
  });

  it("USDC rows follow the same rule", async () => {
    const html = await render(withRails({ addresses: {
      "usdc-ethereum": { address: "TESTUSDCETHEREUM0000", receivesOnNetwork: true },
      "usdc-algorand": { address: "TESTUSDCALGORAND0000", receivesOnNetwork: true, optedInToUsdc: true },
    } }));
    expect(await elements(html, "li.coin")).toHaveLength(2);
    expect((await elements(html, ".coin-net")).map(el => el.text)).toEqual([
      "Send only USDC on Ethereum mainnet, not a layer-2 network.",
      "Send only USDC on the Algorand network.",
    ]);
    const all = allUnset();
    const addresses = coins.map((coin, index) => `${coin.id === "zec" ? "zs1" : "TEST"}COIN${index}0000`);
    for (const [index, coin] of coins.entries()) all.addresses[coin.id] = {
      address: addresses[index], receivesOnNetwork: true,
      ...(coin.id === "zec" ? { noTransparentReceiver: true as const } : {}),
      ...(coin.id === "usdc-algorand" ? { optedInToUsdc: true as const } : {}),
    };
    const full = await render(all);
    expect(await elements(full, "li.coin")).toHaveLength(13);
    // An independent list catches changes to the source order and network words too.
    const expected = [
      "Send only BTC on the Bitcoin network.",
      "Send only ETH on Ethereum mainnet, not a layer-2 network.",
      "Send only SOL on the Solana network.",
      "Send only ALGO on the Algorand network.",
      "Send only SUI on the Sui network.",
      "Send only ADA on the Cardano network.",
      "Send only NIGHT on the Cardano network.",
      "Send only XMR on the Monero network.",
      "Send only ZEC on the Zcash network.",
      "Send only USDC on Ethereum mainnet, not a layer-2 network.",
      "Send only USDC on the Solana network.",
      "Send only USDC on the Algorand network.",
      "Send only USDC on the Sui network.",
    ];
    expect(coins.map(coin => `Send only ${coin.ticker} on ${coin.network}.`)).toEqual(expected);
    expect((await elements(full, ".coin-net")).map(el => el.text)).toEqual(expected);
    const coinRows = await elements(full, "li.coin");
    for (const [index, row] of coinRows.entries()) {
      expect(row.text).toContain(addresses[index]);
      expect(row.text).toContain(expected[index]);
    }
    expect(readyRails(all, testHosts).coins.map(({ coin }) => coin.id)).toEqual(coins.map(coin => coin.id));
    const rows = await elements(full, ".coin-n");
    expect(rows.map(el => el.text)).toEqual([
      "Bitcoin (BTC)", "Ethereum (ETH)", "Solana (SOL)", "Algorand (ALGO)", "Sui (SUI)", "Cardano (ADA)", "Night (NIGHT)", "Monero (XMR)", "Zcash (ZEC)",
      "USD Coin (USDC)", "USD Coin (USDC)", "USD Coin (USDC)", "USD Coin (USDC)",
    ]);
    const glyphs = await elements(full, "svg.coin-g");
    expect(glyphs).toHaveLength(13);
    for (const el of await elements(full, ".coin-g, .coin-g *")) {
      for (const attr of ["fill", "stroke", "style"]) expect(el.attrs).not.toHaveProperty(attr);
    }
  });

  it("The shipped file is consistent", () => {
    expect(railsProblems(rails, hosts)).toEqual([]);
    for (const block of [rails.staging, rails.production]) {
      for (const entry of values(block)) expect(entry).toBe(UNSET);
    }
    expect(hosts).toEqual({ stripe: [], patreon: ["patreon.com", "www.patreon.com"], buymeacoffee: ["buymeacoffee.com"] });
    expect(source.match(/PLACEHOLDER — UNSET/g)).toHaveLength(32);
    expect(railsProblems({ staging: allUnset(), production: withRails({ stripe: { url: "https://pay.example/x", donorTypesAmount: true } }) }, hosts))
      .toEqual(["production.stripe: invalid link"]);
    expect(railsProblems({ staging: withRails({ addresses: { btc } }), production: withRails({ addresses: { btc } }) }, hosts))
      .toEqual([`staging and production share a value: ${btc.address}`]);
    expect(railsProblems({ staging: withRails({ patreon: { url: "https://www.patreon.com/project", projectPage: true } }), production: allUnset() }, hosts))
      .toEqual(["staging.patreon: must stay UNSET"]);
  });

  it("railsFor selects only the named environment", () => {
    expect(railsFor("production")).toBe(rails.production);
    expect(railsFor("staging")).toBe(rails.staging);
    for (const environment of ["", "preview", undefined]) {
      expect(railsFor(environment)).toEqual(allUnset());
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
    expect((await elements(html, ".uw > p"))[0].text).toBe("Fund one of the three tools, or one country’s archive, in full. We write down what the money does and publish the agreement before any wire.");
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
