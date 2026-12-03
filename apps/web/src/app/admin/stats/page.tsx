import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";

export const metadata: Metadata = { title: "Statistiques", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const DAY = 86_400_000;
const NETWORK_LABEL: Record<string, string> = {
  amazon: "Amazon",
  awin: "Awin",
  skimlinks: "Skimlinks",
  none: "Sans affiliation",
};

/**
 * Admin-only stats (ADMIN_EMAILS): affiliate clicks by network and shop, daily clicks, and a few growth numbers.
 * Shops with many clicks on "Skimlinks" are candidates for a direct Awin deal (no Skimlinks cut).
 */
export default async function AdminStatsPage() {
  if (!(await isAdmin())) notFound();

  const now = Date.now();
  const since7 = new Date(now - 7 * DAY);
  const since30 = new Date(now - 30 * DAY);

  const [byNetwork7, byNetwork30, byDomain, daily, users, newUsers7, wishes, newWishes7, lists] = await Promise.all([
    prisma.affiliateClick.groupBy({ by: ["network"], where: { createdAt: { gte: since7 } }, _count: { _all: true } }),
    prisma.affiliateClick.groupBy({ by: ["network"], where: { createdAt: { gte: since30 } }, _count: { _all: true } }),
    prisma.affiliateClick.groupBy({
      by: ["domain", "network"],
      where: { createdAt: { gte: since30 } },
      _count: { _all: true },
      orderBy: { _count: { domain: "desc" } },
      take: 25,
    }),
    prisma.$queryRaw<{ day: Date; clicks: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, count(*) AS clicks
      FROM "AffiliateClick"
      WHERE "createdAt" >= ${since30}
      GROUP BY 1 ORDER BY 1`,
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: since7 } } }),
    prisma.wish.count(),
    prisma.wish.count({ where: { createdAt: { gte: since7 } } }),
    prisma.collection.count(),
  ]);

  const total = (rows: { _count: { _all: number } }[]) => rows.reduce((n, r) => n + r._count._all, 0);
  const clicks7 = total(byNetwork7);
  const clicks30 = total(byNetwork30);
  const networks = [...new Set([...byNetwork30.map((r) => r.network)])].sort();
  const count = (rows: { network: string; _count: { _all: number } }[], n: string) => rows.find((r) => r.network === n)?._count._all ?? 0;

  // 30 days, zeros included, oldest first.
  const perDay = new Map(daily.map((d) => [new Date(d.day).toISOString().slice(0, 10), Number(d.clicks)]));
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(now - (29 - i) * DAY).toISOString().slice(0, 10);
    return { day: d, clicks: perDay.get(d) ?? 0 };
  });
  const max = Math.max(1, ...days.map((d) => d.clicks));

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 space-y-10">
        <h1 className="text-2xl font-semibold">Statistiques</h1>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Kpi label="Clics produits · 7 j" value={clicks7} />
          <Kpi label="Clics produits · 30 j" value={clicks30} />
          <Kpi label="Utilisateurs" value={users} sub={`+${newUsers7} en 7 j`} />
          <Kpi label="Envies" value={wishes} sub={`+${newWishes7} en 7 j · ${lists} listes`} />
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-medium">Clics par jour · 30 j</h2>
          <div className="flex items-end gap-1 h-32 rounded-2xl border border-border/60 bg-card p-3" role="img" aria-label="Clics par jour sur 30 jours">
            {days.map((d) => (
              <div key={d.day} className="flex-1 flex flex-col justify-end h-full" title={`${d.day} : ${d.clicks} clic${d.clicks > 1 ? "s" : ""}`}>
                <div className="rounded-sm bg-foreground/80" style={{ height: `${(d.clicks / max) * 100}%`, minHeight: d.clicks ? 2 : 0 }} />
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-medium">Par réseau</h2>
          <Table
            head={["Réseau", "7 j", "30 j"]}
            rows={networks.map((n) => [NETWORK_LABEL[n] ?? n, count(byNetwork7, n), count(byNetwork30, n)])}
            empty="Aucun clic pour l'instant."
          />
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-medium">Boutiques les plus cliquées · 30 j</h2>
          <p className="text-sm text-muted-foreground">
            Une boutique très cliquée via Skimlinks mérite une inscription directe sur Awin (pas de commission partagée).
          </p>
          <Table
            head={["Boutique", "Réseau", "Clics"]}
            rows={byDomain.map((r) => [r.domain || "?", NETWORK_LABEL[r.network] ?? r.network, r._count._all])}
            empty="Aucun clic pour l'instant."
          />
        </section>
      </main>
      <Footer />
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value.toLocaleString("fr-FR")}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: (string | number)[][]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-border/60">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-muted-foreground">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`px-4 py-2 font-medium ${i > 0 ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-border/60">
              {r.map((c, j) => (
                <td key={j} className={`px-4 py-2 ${j > 0 ? "text-right tabular-nums" : ""}`}>
                  {typeof c === "number" ? c.toLocaleString("fr-FR") : c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
