import type { testEnv } from "./sign-in";

// Counts how many times a request waits for storage. Reads asked for together are held at one gate and leave as one
// round trip; a read that needs an earlier answer can only come to a later gate.
export function countRoundTrips(environment: ReturnType<typeof testEnv>) {
  const count = { trips: 0 };
  let gate: Promise<void> | undefined;
  const pass = () => gate ??= scheduler.wait(50).then(() => { gate = undefined; count.trips++; });
  const originals = new WeakMap<object, D1PreparedStatement>();
  const statement = (original: D1PreparedStatement): D1PreparedStatement => {
    const held = new Proxy(original, { get(target, key) {
      const value = Reflect.get(target, key);
      if (key === "bind") return (...values: unknown[]) => statement(target.bind(...values));
      return typeof value !== "function" ? value : async (...values: unknown[]) => { await pass(); return Reflect.apply(value, target, values); };
    } });
    originals.set(held, original);
    return held;
  };
  const DB = new Proxy(environment.DB, { get(target, key) {
    if (key === "prepare") return (sql: string) => statement(target.prepare(sql));
    if (key === "batch") return async (list: D1PreparedStatement[]) => { await pass(); return target.batch(list.map(item => originals.get(item)!)); };
    const value = Reflect.get(target, key);
    return typeof value === "function" ? value.bind(target) : value;
  } });
  const SCANS = new Proxy(environment.SCANS, { get(target, key) {
    const value = Reflect.get(target, key);
    return typeof value !== "function" ? value : async (...values: unknown[]) => { await pass(); return Reflect.apply(value, target, values); };
  } });
  return { count, environment: { ...environment, DB, SCANS } as ReturnType<typeof testEnv> };
}
