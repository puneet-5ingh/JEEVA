// Refuses to run destructive database commands against anything other than a
// local development database. Used by `npm run db:fresh`.
const raw = process.env.DATABASE_URL ?? "";
let host = "";
try {
  host = new URL(raw).hostname;
} catch {
  console.error("db:fresh blocked: DATABASE_URL is missing or invalid.");
  process.exit(1);
}
const isLocal = ["localhost", "127.0.0.1", "::1"].includes(host);
if (!isLocal || process.env.NODE_ENV === "production") {
  console.error(`db:fresh blocked: refusing to reset non-local database host "${host}". This command erases all data.`);
  process.exit(1);
}
console.log(`db:fresh: local database host "${host}" confirmed.`);
