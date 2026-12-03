export async function flapDetector(binding: RateLimit | undefined, key: string | null): Promise<boolean> {
  if (!binding || key === null) return false;
  try {
    return !(await binding.limit({ key })).success;
  } catch {
    // P123: a failed limiter must not stop honest agents.
    console.error("Rate limiter failed; the call was allowed.");
    return false;
  }
}

export function deskPaused(env: { DESK_PAUSED?: string }): boolean {
  return !!env.DESK_PAUSED;
}

export function networkKey(address: string | undefined | null): string | null {
  if (!address) return null;
  if (!address.includes(":")) return address;
  const [head, tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  // A dotted IPv4 tail occupies two IPv6 groups.
  const missing = 8 - left.length - right.length - (address.includes(".") ? 1 : 0);
  const groups = tail === undefined ? left : [...left, ...Array(missing).fill("0"), ...right];
  return groups.slice(0, 4).map(group => group.replace(/^0+/, "") || "0").join(":");
}
