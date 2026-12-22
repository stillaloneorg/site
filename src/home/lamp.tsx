// Home's first screen: a typed page under the desk lamp of the logo (Fred MF1d, drawing A of 22 Dec 2026).
// A drawing, not a document: it is decorative, has no caption and names no page waiting to be read.
export function Lamp() {
  return <div class="fs-scene"><div class="fs-crop">
    <svg viewBox="0 0 632 640" aria-hidden="true" focusable="false">
    <defs>
    <linearGradient id="fsCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="fs-c0"/><stop offset=".55" class="fs-c1"/><stop offset="1" class="fs-c2"/></linearGradient>
    <radialGradient id="fsShade" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="250" gradientTransform="translate(205 150) scale(1 .76)"><stop offset=".5" class="fs-s0"/><stop offset="1" class="fs-s1"/></radialGradient>
    <radialGradient id="fsGlow"><stop offset="0" class="fs-g0"/><stop offset="1" class="fs-c2"/></radialGradient>
    </defs>
    <ellipse class="fs-lit" cx="268" cy="250" rx="360" ry="270" fill="url(#fsGlow)"/>
    <g transform="translate(222 125) rotate(2.4) translate(-207.5 0)">
    <rect class="pp" width="415" height="600" rx="3" filter="url(#art-def-pageShadow)"/>
    <rect width="415" height="600" rx="3" fill="url(#art-def-paperVig)"/>
    <rect width="415" height="600" filter="url(#art-def-grain)" opacity=".8"/>
    <rect class="pedge" width="415" height="600" rx="3"/>
    </g>
    <path class="fs-lit" d="M205 98H331L462 470H74Z" fill="url(#fsCone)"/>
    <g transform="translate(222 125) rotate(2.4) translate(-207.5 0)">
    <g transform="scale(2.5)">
    <g transform="translate(83 14)" class="pi" stroke-width=".55" opacity=".8">
    <circle r="5.2"/><circle r="3.4"/>
    <path d="M-1.8-.4L0-2.2L1.8-.4M0-2.2V2"/>
    </g><text class="pk" x="83" y="29" text-anchor="middle" font-size="7.6" font-weight="700" letter-spacing=".5">DEPARTMENT OF THE AIR FORCE</text><text class="pk" x="83" y="37.5" text-anchor="middle" font-size="5.9" letter-spacing=".35">AIR FORCE SYSTEMS COMMAND</text>
    <path class="pi" d="M44 42.5h78" stroke-width=".5" opacity=".7"/><text class="pt" x="150" y="54" text-anchor="end" font-size="5.4">TDET (UFO) 66-0321</text>
    <g class="pt" font-size="6">
    <text x="16" y="68" opacity="0.95">SUBJECT: Report of unidentified</text>
    <text x="16" y="78.6" opacity="0.82">aerial object, 20 March 1966.</text>
    <text x="16" y="89.2" opacity="0.95">1. At 2130 hours two witnesses</text>
    <text x="16" y="99.8" opacity="0.95">observed a red and white light</text>
    <text x="16" y="110.4" opacity="0.82">moving low over the marsh, then</text>
    <text x="16" y="121" opacity="0.95">rising rapidly to the east.</text>
    <text x="16" y="131.6" opacity="0.95">2. Duration: approx. 4 minutes.</text>
    <text x="16" y="142.2" opacity="0.82">3. Weather: clear, light wind.</text>
    </g>
    <path class="pi" stroke-width=".75" opacity=".75" stroke-linecap="round" d="M20 172c5-9 9-3 12-6s3 7 8 2 5-7 8-1 4 5 11-3M24 177h30"/><text class="pt" x="20" y="185" font-size="4.6" opacity=".8">Major, USAF</text>
    <g opacity=".6" transform="translate(118 170) rotate(-14)"><circle class="ps1" r="18" stroke-width="1.1"/><circle class="ps1" r="12.6" stroke-width=".5"/>
    <path id="fsArc" d="M-15.2 0a15.2 15.2 0 1 1 30.4 0a15.2 15.2 0 1 1-30.4 0" fill="none"/><text class="ps1f" font-size="3.7" letter-spacing=".3"><textPath href="#fsArc">PROJECT BLUE BOOK · FTD · WPAFB ·</textPath></text><text class="ps1f" y="1.6" text-anchor="middle" font-size="4.6" font-weight="700">FILED</text>
    </g>
    </g>
    <rect class="fs-shade fs-off" x="-1" y="-1" width="417" height="602" rx="3"/>
    <rect class="fs-dim fs-lit" x="-1" y="-1" width="417" height="602" rx="3" fill="url(#fsShade)"/>
    </g>
    <g class="fs-lamp">
    <g class="fs-wide">
    <path class="fs-arm" d="M372 68L601 232L579 622"/><circle cx="601" cy="232" r="17"/>
    <rect x="526" y="612" width="106" height="28" rx="14"/>
    </g>
    <g class="fs-tight">
    <path class="fs-arm" d="M372 68L447 178L437 366"/><circle cx="447" cy="178" r="15"/>
    <rect x="383" y="357" width="84" height="24" rx="12"/>
    </g>
    <g transform="translate(114 -40) scale(3.5)">
    <path d="M30 28a14 13 0 0 1 28 0Z"/>
    <ellipse cx="44" cy="32" rx="32" ry="9"/>
    <g class="fs-bulbs"><circle cx="30" cy="34" r="2.5"/><circle cx="44" cy="36" r="2.5"/><circle cx="58" cy="34" r="2.5"/>
    </g>
    </g>
    </g></svg>
  </div></div>;
}
