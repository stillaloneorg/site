import { Notice } from "../design/components";
import { accepted, readyRails, type CoinId, type Hosts, type Rails } from "./rails";
import type { Supporter } from "./supporters";

function ExternalIcon() {
  return <svg class="ext" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5L7.5 8.5M12 9.5v3a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3"/></svg>;
}

// Algorand and Midnight come from the self-hosted marks sprite, labelled with the network's name.
const spriteMarks: Partial<Record<CoinId, string>> = { algo: "Algorand", night: "Midnight" };

function CoinGlyph({ id }: { id: CoinId }) {
  const label = spriteMarks[id];
  if (label) return <svg class="coin-g" viewBox="0 0 32 32" role="img" aria-label={label}><use href={`/assets/support/marks/v2/networks.svg#${id}`}/></svg>;
  return <svg class="coin-g" viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="14.5"/>
    {id === "btc" && <path d="M12.5 9.5v13M12.5 9.5h5a3 3 0 0 1 0 6h-5M12.5 15.5h6a3.5 3.5 0 0 1 0 7h-6M14.5 7.5v2M17.5 7.5v2M14.5 22.5v2M17.5 22.5v2"/>}
    {id === "eth" && <><path d="M16 6.5L9.5 16.6 16 20.4l6.5-3.8zM9.5 18l6.5 7.5 6.5-7.5L16 21.8z"/><path d="M16 6.5v13.9M9.5 16.6l6.5-2.9 6.5 2.9"/></>}
    {id === "sol" && <path d="M10.5 11.5h11l-2 2.5h-11zM10.5 17h11l-2 2.5h-11zM10.5 22.5h11l-2-2.5h-11z" transform="translate(0 -3)"/>}
    {id === "sui" && <path d="M16 7.5c-3 4-6 6.6-6 10a6 6 0 0 0 12 0c0-3.4-3-6-6-10zM11.5 18.5c1.5 1.6 3 1.6 4.500 0s3-1.6 4.500 0"/>}
    {id === "ada" && <><circle cx="16" cy="16" r="1.6"/><circle cx="16" cy="8.5" r="1"/><circle cx="16" cy="23.5" r="1"/><circle cx="9.5" cy="12.2" r="1"/><circle cx="22.5" cy="12.2" r="1"/><circle cx="9.5" cy="19.8" r="1"/><circle cx="22.5" cy="19.8" r="1"/></>}
    {id === "xmr" && <path d="M8.5 21.5v-9l7.5 7.500 7.500-7.500v9M8.5 21.5h3M20.500 21.500h3"/>}
    {id === "zec" && <path d="M10.500 10.500h11l-11 11h11M16 8v16"/>}
  </svg>;
}

// "A", "A or B", "A, B or C".
function either(items: readonly string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

export function GiveMoney({ rails, hosts }: { rails: Rails; hosts: Hosts }) {
  const ready = readyRails(rails, hosts);
  const providers = [
    { key: "stripe", label: "Stripe", url: ready.stripe },
    { key: "patreon", label: "Patreon", url: ready.patreon },
    { key: "buymeacoffee", label: "Buy Me a Coffee", url: ready.buymeacoffee },
  ].filter(provider => provider.url !== null);
  if (!providers.length && !ready.coins.length) {
    return <div class="gp"><p class="give-closed">Giving is not open yet.</p></div>;
  }
  const monthlyPlatforms = [ready.patreon && "Patreon", ready.buymeacoffee && "Buy Me a Coffee"].filter(Boolean);
  const networks = new Set(ready.coins.map(({ coin }) => coin.network)).size;
  const monthly = monthlyPlatforms.length ? ` For a monthly gift, use ${monthlyPlatforms.join(" or ")}.` : "";
  return <div class="gp">
    {providers.length > 0 && <div class="gp-part gp-pay">
      {providers.length > 1 && <>
        <p class="sr-only" id="pv-name">Giving provider</p>
        {providers.map((provider, index) => <input type="radio" class={`pv-in pv-in-${provider.key}`} name="provider" id={`pv-${provider.key}`} checked={index === 0} aria-label={provider.label} aria-describedby="pv-name"/>)}
        <div class="seg" role="presentation" aria-hidden="true">
          {providers.map(provider => <label class="seg-b" for={`pv-${provider.key}`}>{provider.label}</label>)}
        </div>
      </>}
      {providers.map(provider => <div class={`pv-panel pv-${provider.key}`}>
        {provider.key === "stripe" ? <>
          <a class="btn btn-primary btn-lg gp-give" href={provider.url!}>Give once</a>
          <p class="gp-note">Card payments by Stripe.{monthly}</p>
          <p class="gp-note">If you are not sure a payment went through, write to <a href="mailto:firstcontact@stillalone.org">firstcontact@stillalone.org</a> before trying again.</p>
        </> : <>
          <p class="pat-p">{provider.key === "patreon"
            ? "Already on Patreon? Give there, monthly or yearly. The tiers and what each one gives are on Patreon; what Still Alone publishes stays public for everyone."
            : "Already on Buy Me a Coffee? Give there, once or as a membership. The levels and what each one gives are on Buy Me a Coffee; what Still Alone publishes stays public for everyone."}</p>
          <a class="btn btn-outline btn-lg gp-give" href={provider.url!} target="_blank" rel="noopener noreferrer">{provider.key === "patreon" ? "Open our Patreon" : "Open our Buy Me a Coffee page"}<ExternalIcon/><span class="sr-only"> (opens in a new tab)</span></a>
          <p class="gp-note">Opens {provider.key === "patreon" ? "patreon.com" : "buymeacoffee.com"} in a new tab.</p>
        </>}
      </div>)}
    </div>}
    {ready.coins.length > 0 && <div class="gp-part gp-cry"><details class="cry">
      <summary class="cry-t"><span><span class="cry-or">Or send crypto</span><span class="cry-c">Crypto · {networks} network{networks === 1 ? "" : "s"}</span></span></summary>
      <p class="gp-line">Crypto gifts are one-off and cannot be refunded. On most of these networks anyone can see every gift; Monero hides amounts.</p>
      <ul class="coins">{ready.coins.map(({ coin, address }) => <li class="coin">
        <CoinGlyph id={coin.id}/>
        <span class="coin-n">{coin.name} <span class="coin-t">({coin.ticker})</span></span>
        <code class="coin-a">{address}</code>
        <span class="coin-net">Send only {either(accepted(coin))} on {coin.network}.</span>
        {"also" in coin && <span class="coin-net">{coin.also.map(ticker =>
          <svg class="coin-mk" role="img" aria-label={ticker}><use href={`/assets/support/marks/v1/stablecoins.svg#${ticker.toLowerCase()}`}/></svg>)}Also accepts {coin.also.join(" and ")}.</span>}
      </li>)}</ul>
    </details></div>}
  </div>;
}

export function giftReturned(gift: string | undefined): boolean {
  return gift === "thanks";
}

export function ReturnNotice() {
  return <Notice kind="tinted">Thank you. If you are not sure your payment went through, write to <a href="mailto:firstcontact@stillalone.org">firstcontact@stillalone.org</a> before trying again.</Notice>;
}

export const underwriteSubjects = ["the timeline", "the map", "the search", "one country's archive"] as const;

function mail(subject: string, body: string) {
  return `mailto:firstcontact@stillalone.org?subject=${encodeURIComponent(subject).replace(/'/g, "%27")}&body=${encodeURIComponent(body).replace(/'/g, "%27")}`;
}

export function underwriteMail(subject: (typeof underwriteSubjects)[number]) {
  return mail(`Underwrite a build: ${subject}`, `I would like to talk about underwriting ${subject}.\n\nWho I am:\nWhat I would fund:\nHow to reach me:\n`);
}

export const recordsMail = mail("Records for Still Alone", "Reference, or where the files are:\nRights (public domain, or mine to give):\nHow to reach me:\n");

export function Underwrite() {
  return <details class="uw" id="underwrite">
    <summary class="major">Discuss a major gift</summary>
    <div class="uw-p">
      <h3>Underwrite a build</h3>
      <p>Fund one of the three tools, or one country’s archive, in full. We write down what the money does and publish the agreement before any wire.</p>
      <ul class="uw-links">{underwriteSubjects.map(subject => <li><a class="btn btn-outline" href={underwriteMail(subject)}>Write to the founder about {subject}</a></li>)}</ul>
    </div>
  </details>;
}

export function RecordsDraft() {
  return <a class="btn btn-primary" href={recordsMail}>Tell us what you have</a>;
}

export function SupportersList({ list }: { list: readonly Supporter[] }) {
  if (!list.length) return <p class="led-empty">No supporters listed yet.</p>;
  return <div class="ledger"><table>
    <thead><tr><th scope="col">Date</th><th scope="col">Name</th><th scope="col">How they helped</th></tr></thead>
    <tbody>{list.map(({ date, name, help, crypto }) => <tr>
      <td class="d">{date}</td>
      <td class={name ? "who" : "who anon"}>{name ?? (crypto ? "anonymous · crypto" : "anonymous")}</td>
      <td class="how"><i></i>{help}</td>
    </tr>)}</tbody>
  </table></div>;
}

export function latestSupporters(list: readonly Supporter[]) {
  return list.slice(-3);
}
