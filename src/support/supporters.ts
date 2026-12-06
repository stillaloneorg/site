export type Help = "money" | "documents" | "knowledge" | "time";
export type Supporter = {
  date: string; // YYYY-MM-DD
  name: string | null; // The requested listing name, or anonymous.
  help: Help;
  crypto?: true; // Only for an unnamed crypto gift.
};

// Fred: rows are in arrival order, oldest first. List a name only on the supporter's
// request; never an amount, tier, platform, email, payment reference, customer id or
// handle. Someone who asked not to be listed has no row. A name in Git stays in its history.
export const supporters: readonly Supporter[] = [];
