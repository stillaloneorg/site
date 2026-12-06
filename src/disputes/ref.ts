export function reportRef(n: number): string {
  return "D-" + String(n).padStart(4, "0");
}

export function parseRef(text: string): number | null {
  if (!/^D-\d{4,}$/.test(text)) return null;
  const n = Number(text.slice(2));
  return Number.isSafeInteger(n) && n > 0 && reportRef(n) === text ? n : null;
}
