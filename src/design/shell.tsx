import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import type { Child } from "hono/jsx";
import { FooterSky } from "./drawings";
import { Logo } from "./logo";

export type Theme = "light" | "dark";

export function cookieTheme(c: Context): Theme {
  return getCookie(c, "theme") === "dark" ? "dark" : "light";
}

const paths = new Map([
  ["Home", "/"], ["Archive", "/archive"], ["Take part", "/take-part"], ["Progress", "/progress"],
  ["Benchmark", "/benchmark"], ["Roadmap", "/roadmap"],
  ["Docs", "/docs"], ["Support", "/support"], ["About", "/about"], ["Sign in", "/sign-in"],
  ["Dashboard", "/dashboard"], ["Review", "/review"], ["Profile and team", "/account"],
  ["Agent setup", "/agent-setup"], ["Account", "/account#account"], ["Sign out", "/sign-out"], ["Method", "/about#method"],
  ["How to verify a document", "/about#verify"], ["Status", "/status"],
  ["Terms", "/terms"], ["Privacy", "/terms#privacy"], ["Cookie choices", "/terms#cookie-choices"],
  ["Removal requests", "/removal-requests"], ["GitHub", "https://github.com/stillaloneorg"],
  ["X", "https://x.com/stillaloneorg"], ["YouTube", "https://www.youtube.com/@stillaloneorg"],
  ["firstcontact@stillalone.org", "mailto:firstcontact@stillalone.org"],
]);
const main = ["Archive", "Take part", "Progress", "Roadmap", "Support"];
const account = ["Dashboard", "Review", "Profile and team", "Agent setup", "Account"];

type HeaderProps = {
  theme: Theme;
  current?: string;
  user?: { handle: string; points: number; lines?: number };
};

function navLink(label: string, current?: string, text = label) {
  return <a href={paths.get(label)} aria-current={current === label ? "page" : undefined}>{text}</a>;
}

export function Header({ theme, current, user }: HeaderProps) {
  const points = user?.points.toLocaleString("en-US");
  const lines = user?.lines;
  const mainLinks = main.map(label => navLink(label, current));
  const initials = user?.handle.replace(/^@/, "").split("_").slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase();
  return (
    <>
      <header class={user ? "site-header is-signed-in" : "site-header"}>
        <div class="wrap hdr">
          <a class="brand" href={paths.get("Home")}>
            <Logo />
            <span class="brand-desc">Open science on UAP</span>
          </a>
          <nav class="nav" aria-label="Main">{mainLinks}</nav>
          <div class="hdr-actions">
            <button type="button" class="theme-btn" aria-label="Dark theme" aria-pressed={theme === "dark" ? "true" : "false"}>
              <svg class="sun" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
              </svg>
              <svg class="moon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
                <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
              </svg>
            </button>
            {user ? (
              <>
                {lines !== undefined && lines > 0 && <a class="for-you" href={paths.get("Review")} data-private="">
                  <span class="fy-n">{lines >= 100 ? "100+" : lines}</span> <span>line{lines === 1 ? "" : "s"}<span class="fy-l"> for you</span></span>
                </a>}
                <details class="me" data-private="">
                  <summary class="me-btn" aria-label="Account menu">
                    <span class="av" aria-hidden="true">{initials}</span>
                    <span class="hd">{user.handle}</span>
                    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M3.5 6l4.5 4.5L12.5 6" />
                    </svg>
                  </summary>
                  <div class="me-menu">
                    <div class="me-id" data-private=""><b>{user.handle}</b><span id="hp" data-f="hp"><b>{points}</b> points this month</span></div>
                    {account.map(label => navLink(label, current))}
                    <hr />
                    <form method="post" action={paths.get("Sign out")}><button type="submit">Sign out</button></form>
                  </div>
                </details>
              </>
            ) : <a class="btn btn-quiet signin" href={paths.get("Sign in")}>Sign in</a>}
            <details class="compact-menu">
              <summary class="btn btn-quiet menu-btn"><span class="menu-label">Menu</span><span class="close-label">Close</span></summary>
              <nav class="menu-panel" aria-label="Main (compact)">
                {user && <div class="me-line" data-private="" id="mp" data-f="mp"><b>{user.handle}</b> · <span class="mono">{points} pts</span></div>}
                {mainLinks}
                {!user && <a class="signin-m" href={paths.get("Sign in")}>Sign in</a>}
              </nav>
            </details>
          </div>
        </div>
      </header>
    </>
  );
}

function Footer() {
  const columns = [
    ["The project", ["About", "Method", "How to verify a document", "Roadmap", "Support", "Status"]],
    ["The work", ["Archive", "Take part", "Progress", "Benchmark", "Docs"]],
    ["Elsewhere", ["GitHub", "X", "YouTube"]],
    ["Contact", ["firstcontact@stillalone.org", "Removal requests", "Terms", "Privacy", "Cookie choices"]],
  ] as const;
  return (
    <footer class="footer">
      <div class="wrap">
        <div class="foot-grid setka">
          <div class="foot-brand"><Logo /><p>Open science on UAP</p></div>
          {columns.map(([title, labels]) => (
            <div><h2>{title}</h2><ul>{labels.map(label => <li>{navLink(label)}</li>)}</ul></div>
          ))}
        </div>
        <p class="small-print">Scans as released by their holders. Text and translations are open.</p>
      </div>
      <FooterSky />
    </footer>
  );
}

const script = `document.addEventListener('click',event=>{
  if(event.target.closest('.theme-btn')){
    const root=document.documentElement;
    const dark=root.dataset.theme!=='dark';
    root.dataset.theme=dark?'dark':'light';
    document.cookie='theme='+root.dataset.theme+'; Path=/; Max-Age=31536000; SameSite=Lax; Secure';
    document.querySelectorAll('.theme-btn').forEach(button=>button.setAttribute('aria-pressed',String(dark)));
  }
  document.querySelectorAll('.site-header details[open]').forEach(menu=>{
    if(!menu.contains(event.target)) menu.open=false;
  });
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape') return;
  const menus=[...document.querySelectorAll('.site-header details[open]')];
  const menu=menus.find(item=>item.contains(event.target))||menus.find(item=>item.offsetWidth);
  if(menu){
    menu.open=false;
    menu.querySelector('summary').focus();
  }
});`;

export function jsonLd(value: object): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,
    character => "\\u" + character.charCodeAt(0).toString(16).padStart(4, "0"));
}

// A page's own link preview; every other page keeps the site's picture.
type Preview = { title: string; description: string; image: string; width: number; height: number; alt: string };

export function Shell({ title, theme, current, user, children, description, canonical, structured, preview }: HeaderProps & {
  title: string;
  children?: Child;
  description?: string;
  canonical?: string;
  structured?: object;
  preview?: Preview;
}) {
  return (
    <html lang="en" data-theme={theme}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title} · Still Alone</title>
        {description !== undefined && <meta name="description" content={description} />}
        {canonical !== undefined && <link rel="canonical" href={canonical} />}
        {description !== undefined && canonical !== undefined && <>
          <meta property="og:type" content="website" />
          <meta property="og:site_name" content="Still Alone" />
          <meta property="og:title" content={preview?.title ?? title} />
          <meta property="og:description" content={preview?.description ?? description} />
          <meta property="og:url" content={canonical} />
          <meta property="og:image" content={preview?.image ?? new URL("/social.png", canonical).href} />
          <meta property="og:image:width" content={String(preview?.width ?? 1200)} />
          <meta property="og:image:height" content={String(preview?.height ?? 630)} />
          <meta property="og:image:alt" content={preview?.alt ?? "Are we still alone? Open science on UAP."} />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:site" content="@stillaloneorg" />
        </>}
        {structured !== undefined && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />}
        <link rel="preload" href="/assets/fonts/v1/inter/inter-latin.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
        <link rel="stylesheet" href="/assets/v6/tokens.css" />
        <link rel="stylesheet" href="/assets/v8/site.css" />
      </head>
      <body>
        <a class="saucer-skip" href="#main">Skip to content</a>
        <Header theme={theme} current={current} user={user} />
        <main id="main" tabindex={-1}>{children}</main>
        <Footer />
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </body>
    </html>
  );
}
