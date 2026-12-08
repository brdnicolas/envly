import Link from "next/link";
import { Logo } from "@/components/logo";
import { AFFILIATE_DISCLOSURE } from "@/lib/affiliate-disclosure";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Produit",
    links: [
      { label: "Accueil", href: "/" },
      { label: "Secret Santa en ligne", href: "/secret-santa" },
      { label: "Idées cadeaux", href: "/idees-cadeaux" },
      { label: "Extension navigateur", href: "/extension" },
      { label: "Installer l'app", href: "/install" },
      { label: "Amis", href: "/friends" },
    ],
  },
  {
    title: "Compte",
    links: [
      { label: "Connexion", href: "/signin" },
      { label: "Inscription", href: "/signup" },
      { label: "Paramètres", href: "/settings" },
    ],
  },
  {
    title: "Aide",
    links: [
      { label: "Aide et contact", href: "/support" },
      { label: "Confidentialité", href: "/privacy.html" },
      { label: "Conditions et mentions légales", href: "/conditions" },
    ],
  },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-auto overflow-hidden border-t border-border/60">
      {/* hairline glow on the top edge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/25 to-transparent"
      />

      <div className="mx-auto max-w-6xl px-6 pt-14 pb-10 md:pt-16 md:pb-12">
        <div className="grid gap-12 md:grid-cols-[1.2fr_2fr]">
          <div className="space-y-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <Logo className="h-7 w-auto" />
              <span className="text-lg font-semibold tracking-tight">
                Envly
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              Wishlists partagées, surprises préservées. Vos proches savent quoi
              offrir — vous ne saurez jamais qui l&apos;a réservé.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6">
            {COLUMNS.map((col) => (
              <nav key={col.title} aria-label={col.title} className="space-y-4">
                <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground/70">
                  {col.title}
                </p>
                <ul className="space-y-2.5">
                  {col.links.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        className="text-sm text-foreground/80 transition-colors hover:text-foreground"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <p className="mt-12 max-w-3xl text-xs leading-relaxed text-muted-foreground/80 md:mt-16">{AFFILIATE_DISCLOSURE}</p>

        <div className="mt-6 flex flex-col gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} Envly. Tous droits réservés.</p>
          <p className="tracking-wide">Conçu avec soin en France</p>
        </div>
      </div>
    </footer>
  );
}
