export function Logo({ outline }: { outline?: string } = {}) {
  return (
    <svg viewBox="0 0 318 120" role="img" aria-label="Still Alone">
      <g transform="translate(1.2 7.3) scale(0.88)" fill="currentColor">
        <polygon points="26,40 62,40 78,106 10,106" class="logo-light" opacity=".45" />
        <path d="M30 28 a14 13 0 0 1 28 0 Z" />
        <ellipse cx="44" cy="32" rx="32" ry="9" />
        <g class="logo-light">
          <circle cx="30" cy="34" r="2.5" />
          <circle cx="44" cy="36" r="2.5" />
          <circle cx="58" cy="34" r="2.5" />
        </g>
        <polyline points="73,31 100,58 94,100" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="100" cy="58" r="5.5" />
        <rect x="78" y="99" width="30" height="8" rx="4" />
        <rect x="30" y="68" width="28" height="36" rx="2" fill="none" stroke="currentColor" stroke-width="4" />
        <rect x="35" y="76" width="18" height="5" />
        <path d="M35 89h18M35 96h12" stroke="currentColor" stroke-width="3" />
      </g>
      {outline ? <path d={outline} fill="currentColor" />
        : <text class="logo-name" x="118.2" y="74" fill="currentColor">Still Alone</text>}
    </svg>
  );
}
