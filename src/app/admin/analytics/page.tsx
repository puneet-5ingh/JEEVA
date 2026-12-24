import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const metadata = { title: "Visitor analytics" };

export const dynamic = "force-dynamic";

type RangeKey = "today" | "7d" | "30d" | "month" | "all";
const RANGES: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "month", label: "This month" },
  { key: "all", label: "All time" },
];
const MAX_SESSION_SECONDS = 30 * 60;
const DAY_MS = 86400000;

const IST_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const dateKey = (date: Date) => IST_DATE.format(date);
const startOfTodayIST = () => new Date(dateKey(new Date()) + "T00:00:00+05:30");
const count = (value: number) => value.toLocaleString("en-IN");
const percent = (value: number) => `${value.toFixed(1)}%`;

function durationLabel(seconds: number) {
  if (!seconds) return "0s";
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return minutes ? `${minutes}m ${rest}s` : `${rest}s`;
}

function rangeWindow(key: RangeKey): { from?: Date } {
  const today = startOfTodayIST();
  if (key === "today") return { from: today };
  if (key === "7d") return { from: new Date(today.getTime() - 6 * DAY_MS) };
  if (key === "30d") return { from: new Date(today.getTime() - 29 * DAY_MS) };
  if (key === "month") return { from: new Date(dateKey(new Date()).slice(0, 7) + "-01T00:00:00+05:30") };
  return {};
}

function Stat({ title, value, hint }: { title: string; value: string; hint: string }) {
  return (
    <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
      <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{title}</p>
      <p className="mt-2 font-display text-3xl text-[#0A0A0A]">{value}</p>
      <p className="mt-2 text-[11px] leading-5 text-[#8A8A8A]">{hint}</p>
    </div>
  );
}

export default async function VisitorAnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fanalytics");
  const params = await searchParams;
  const range = RANGES.some((item) => item.key === params.range) ? (params.range as RangeKey) : "30d";
  const { from } = rangeWindow(range);

  // Cap keeps the page fast on very busy stores; the cap is shown on the page when it is reached.
  const SESSION_CAP = 50000;
  const sessions = await db.visitorSession.findMany({
    where: from ? { startedAt: { gte: from } } : {},
    select: { visitorId: true, startedAt: true, lastSeenAt: true, pageViews: true, converted: true, landingPath: true, exitPath: true },
    orderBy: { startedAt: "desc" },
    take: SESSION_CAP,
  });
  const capped = sessions.length >= SESSION_CAP;

  const totalSessions = sessions.length;
  const visitorIds = new Set(sessions.map((s) => s.visitorId));
  const buyerIds = new Set(sessions.filter((s) => s.converted).map((s) => s.visitorId));
  const uniqueVisitors = visitorIds.size;
  const buyers = buyerIds.size;
  const nonBuyers = uniqueVisitors - buyers;
  const pageViews = sessions.reduce((sum, s) => sum + s.pageViews, 0);
  const bounces = sessions.filter((s) => s.pageViews <= 1).length;
  const durations = sessions.map((s) => Math.min(MAX_SESSION_SECONDS, Math.max(0, (s.lastSeenAt.getTime() - s.startedAt.getTime()) / 1000)));
  const avgSeconds = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
  const avgPages = totalSessions ? pageViews / totalSessions : 0;
  const buyerRate = uniqueVisitors ? (buyers / uniqueVisitors) * 100 : 0;
  const bounceRate = totalSessions ? (bounces / totalSessions) * 100 : 0;

  const buckets = [
    { name: "Under 30 seconds", value: durations.filter((d) => d < 30).length },
    { name: "30 seconds to 2 minutes", value: durations.filter((d) => d >= 30 && d < 120).length },
    { name: "2 to 5 minutes", value: durations.filter((d) => d >= 120 && d < 300).length },
    { name: "Over 5 minutes", value: durations.filter((d) => d >= 300).length },
  ];
  const bucketMax = Math.max(1, ...buckets.map((b) => b.value));

  // Daily unique visitors for the last 14 days inside the selected window.
  const today = startOfTodayIST();
  const dayRows = Array.from({ length: 14 }, (_, index) => {
    const start = new Date(today.getTime() - (13 - index) * DAY_MS);
    const key = dateKey(start);
    const ids = new Set(sessions.filter((s) => dateKey(s.startedAt) === key).map((s) => s.visitorId));
    return { label: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }).format(start), value: ids.size, inWindow: !from || start >= from };
  });
  const dayMax = Math.max(1, ...dayRows.map((d) => d.value));
  const visitsPerVisitor = new Map<string, number>();
  for (const session of sessions) visitsPerVisitor.set(session.visitorId, (visitsPerVisitor.get(session.visitorId) ?? 0) + 1);
  const returningVisitors = [...visitsPerVisitor.values()].filter((visits) => visits > 1).length;

  const tally = (items: (string | null)[]) => {
    const map = new Map<string, number>();
    for (const item of items) if (item) map.set(item, (map.get(item) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  };
  const topLanding = tally(sessions.map((s) => s.landingPath));
  const topExit = tally(sessions.map((s) => s.exitPath));

  return (
    <main className="min-h-screen bg-[#EFEFEF] px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[0.28em] text-[#0A0A0A]">JEEVA · Owner administration</p>
            <h1 className="font-display text-4xl sm:text-5xl">Visitor analytics</h1>
            <p className="mt-2 max-w-2xl text-sm text-[#5C5C5C]">How many people visit the store, how long they stay, and how many of them buy. Visitors are anonymous browser visits; no name, email or IP address is stored.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {RANGES.map((item) => (
              <Link key={item.key} href={`/admin/analytics?range=${item.key}`} className={`border px-4 py-2.5 text-[10px] uppercase tracking-[0.18em] transition ${item.key === range ? "border-[#0A0A0A] bg-[#0A0A0A] text-[#FFFFFF]" : "border-[#0A0A0A]/40 text-[#0A0A0A] hover:border-[#0A0A0A]"}`}>{item.label}</Link>
            ))}
          </div>
        </header>

        {capped && <p className="border border-amber-500/40 bg-[#F5F5F5] px-4 py-3 text-xs text-[#0A0A0A]">This period has more than {count(SESSION_CAP)} visits. Figures are based on the latest {count(SESSION_CAP)}; choose a shorter period for an exact count.</p>}

        <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${buyerRate >= 1 ? "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800" : "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]"}`}>
          <span>{count(nonBuyers)} visitors browsed without buying in this period · conversion {percent(buyerRate)}</span>
          <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · traffic</span>
        </section>

        <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
          <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Traffic brief · live</p>
          <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
            {count(uniqueVisitors)} unique visitors · {count(totalSessions)} visits · {count(buyers)} bought · bounce rate {percent(bounceRate)} · {count(returningVisitors)} returning.
          </p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat title="Unique visitors" value={count(uniqueVisitors)} hint="Different browsers that visited in this period" />
          <Stat title="Visits" value={count(totalSessions)} hint="A visit ends after 30 minutes without activity" />
          <Stat title="Visitors who bought" value={count(buyers)} hint={`Conversion ${percent(buyerRate)} of visitors`} />
          <Stat title="Visitors who did not buy" value={count(nonBuyers)} hint="Browsed but did not place an order" />
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat title="Average time on site" value={durationLabel(avgSeconds)} hint="Time from first to last activity, per visit" />
          <Stat title="Pages per visit" value={avgPages ? avgPages.toFixed(1) : "0"} hint={`${count(pageViews)} page views in total`} />
          <Stat title="Bounce rate" value={percent(bounceRate)} hint="Visits that looked at only one page" />
          <Stat title="Returning visitors" value={count(returningVisitors)} hint="Visitors who came back more than once in this period" />
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
            <p className="text-[9px] uppercase tracking-[0.2em] text-[#0A0A0A]">Daily visitors</p>
            <h2 className="mb-5 font-display text-2xl">Last 14 days</h2>
            <div className="flex h-48 items-end gap-2">
              {dayRows.map((day) => (
                <div key={day.label} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2">
                  <div className={`w-full ${day.inWindow ? "bg-gradient-to-t from-[#0A0A0A] to-[#0A0A0A]" : "bg-black/5"}`} style={{ height: `${Math.max(3, (day.value / dayMax) * 100)}%` }} title={`${day.label}: ${day.value} visitors`} />
                  <span className="truncate text-center text-[9px] text-[#8A8A8A]">{day.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
            <p className="text-[9px] uppercase tracking-[0.2em] text-[#0A0A0A]">Time on site</p>
            <h2 className="mb-5 font-display text-2xl">How long visitors stay</h2>
            <div className="space-y-4">
              {buckets.map((bucket) => (
                <div key={bucket.name}>
                  <div className="mb-1 flex justify-between gap-3 text-xs"><span className="text-[#333333]">{bucket.name}</span><span className="tabular-nums text-[#0A0A0A]">{count(bucket.value)}</span></div>
                  <div className="h-1.5 overflow-hidden bg-black/10"><div className="h-full bg-[#0A0A0A]" style={{ width: `${Math.max(2, (bucket.value / bucketMax) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-[10px] leading-5 text-[#8A8A8A]">Time is measured from activity pings sent every 30 seconds, so very short visits show as under 30 seconds.</p>
          </div>
        </section>

        <section className="grid gap-5 xl:grid-cols-2">
          <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
            <p className="text-[9px] uppercase tracking-[0.2em] text-[#0A0A0A]">Where visits start</p>
            <h2 className="mb-4 font-display text-2xl">Top landing pages</h2>
            {topLanding.length ? <ul className="divide-y divide-black/10 text-sm">{topLanding.map(([path, value], i) => <li key={path} className="flex justify-between gap-3 py-2.5"><span className="flex min-w-0 items-center gap-3"><span className="tabular-nums text-xs text-[#8A8A8A]">{i + 1}</span><span className="truncate text-[#333333]">{path}</span></span><span className="tabular-nums text-[#0A0A0A]">{count(value)}</span></li>)}</ul> : <p className="py-5 text-sm text-[#8A8A8A]">No visits in this period yet.</p>}
          </div>
          <div className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
            <p className="text-[9px] uppercase tracking-[0.2em] text-[#0A0A0A]">Where visits end</p>
            <h2 className="mb-4 font-display text-2xl">Top exit pages</h2>
            {topExit.length ? <ul className="divide-y divide-black/10 text-sm">{topExit.map(([path, value], i) => <li key={path} className="flex justify-between gap-3 py-2.5"><span className="flex min-w-0 items-center gap-3"><span className="tabular-nums text-xs text-[#8A8A8A]">{i + 1}</span><span className="truncate text-[#333333]">{path}</span></span><span className="tabular-nums text-[#0A0A0A]">{count(value)}</span></li>)}</ul> : <p className="py-5 text-sm text-[#8A8A8A]">No visits in this period yet.</p>}
            <p className="mt-4 text-[10px] leading-5 text-[#8A8A8A]">An exit on the checkout or cart page can show where customers drop off.</p>
          </div>
        </section>

        <footer className="border-t border-[#0A0A0A]/15 pt-5 text-[10px] leading-5 text-[#8A8A8A]">Visitors are counted per browser. Clearing cookies or using another device starts a new visitor. Conversion counts a visitor once if they place an order within 24 hours of a visit.</footer>
      </div>
    </main>
  );
}
