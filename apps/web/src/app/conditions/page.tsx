import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { AFFILIATE_DISCLOSURE } from "@/lib/affiliate-disclosure";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Conditions d'utilisation et mentions légales",
  description: "Conditions générales d'utilisation d'Envly (site et application) et mentions légales.",
  alternates: { canonical: "/conditions" },
};

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

const mail = <a href={`mailto:${LEGAL.email}`} className="underline underline-offset-4 hover:text-foreground">{LEGAL.email}</a>;

export default function ConditionsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1 px-4 py-12">
        <article className="mx-auto max-w-2xl space-y-10">
          <header className="space-y-3">
            <h1 className="text-3xl font-semibold tracking-tight">Conditions d&apos;utilisation et mentions légales</h1>
            <p className="text-sm text-muted-foreground">
              Applicables au site envly.fr et à l&apos;application Envly (iOS et Android). Dernière mise à jour : {LEGAL.updatedAt}.
            </p>
            <nav className="flex gap-4 text-sm">
              <a href="#cgu" className="underline underline-offset-4">Conditions d&apos;utilisation</a>
              <a href="#mentions" className="underline underline-offset-4">Mentions légales</a>
            </nav>
          </header>

          <div id="cgu" className="scroll-mt-24 space-y-10">
            <Section title="1. Objet">
              <p>
                Envly permet de créer des listes d&apos;envies, de les partager avec ses proches, qui peuvent réserver un cadeau sans que le
                propriétaire de la liste le sache, et d&apos;organiser des Secret Santa. En utilisant Envly, vous acceptez les présentes conditions.
              </p>
            </Section>

            <Section title="2. Compte">
              <p>
                Créer des listes nécessite un compte (e-mail et mot de passe, Google ou Apple). Réserver un cadeau sur une liste publique est
                possible sans compte. Vous devez avoir au moins 15 ans, ou l&apos;accord d&apos;un parent. Vous êtes responsable de la
                confidentialité de vos identifiants et des informations que vous renseignez.
              </p>
              <p>
                Vous pouvez supprimer votre compte à tout moment depuis les paramètres du site ou l&apos;écran Compte de l&apos;application :
                vos listes, envies et données sont alors effacées définitivement.
              </p>
            </Section>

            <Section title="3. Contenus publiés">
              <p>
                Vous restez propriétaire de ce que vous publiez (listes, envies, photos, messages) et nous accordez le droit de l&apos;héberger
                et de l&apos;afficher pour faire fonctionner le service. Une liste publique est visible par toute personne disposant du lien.
              </p>
              <p>
                Il est interdit de publier des contenus illicites, haineux, violents, à caractère sexuel, portant atteinte à la vie privée ou
                aux droits d&apos;autrui, ou de harceler d&apos;autres utilisateurs, y compris par les questions anonymes du Secret Santa.
                Chaque utilisateur peut signaler un contenu ou bloquer une personne. Nous pouvons retirer un contenu ou suspendre un compte qui
                ne respecte pas ces règles.
              </p>
            </Section>

            <Section title="4. Réservations, Secret Santa et rappels">
              <p>
                Les réservations sont anonymes pour le propriétaire de la liste ; elles ne constituent ni un achat ni un engagement. Les tirages
                de Secret Santa sont aléatoires et seul chaque participant connaît la personne à qui il offre. Les rappels (anniversaires,
                événements) sont envoyés par notification aux personnes qui vous suivent, si vous avez renseigné ces dates.
              </p>
            </Section>

            <Section title="5. Liens vers les boutiques et affiliation">
              <p>
                Les envies renvoient vers des boutiques tierces, sur lesquelles se font les achats. Envly ne vend aucun produit et n&apos;est pas
                responsable des prix, de la disponibilité, de la livraison ni des conditions de vente de ces boutiques.
              </p>
              <p>{AFFILIATE_DISCLOSURE}</p>
            </Section>

            <Section title="6. Disponibilité et responsabilité">
              <p>
                Envly est fourni gratuitement, sans publicité. Nous faisons notre possible pour que le service soit disponible et fiable, sans
                pouvoir le garantir en permanence. Les informations des produits (titre, prix, photo) sont récupérées automatiquement et
                peuvent être inexactes.
              </p>
            </Section>

            <Section title="7. Données personnelles">
              <p>
                Le traitement de vos données est décrit dans notre{" "}
                <a href="/privacy.html" className="underline underline-offset-4 hover:text-foreground">politique de confidentialité</a>.
                Vous pouvez exporter vos listes depuis les paramètres.
              </p>
            </Section>

            <Section title="8. Modifications et droit applicable">
              <p>
                Ces conditions peuvent évoluer ; la date de mise à jour figure en haut de cette page. Elles sont soumises au droit français.
                Pour toute question ou réclamation, écrivez-nous à {mail}.
              </p>
            </Section>
          </div>

          <div id="mentions" className="scroll-mt-24 space-y-10 border-t border-border/60 pt-10">
            <Section title="Mentions légales">
              <p>
                <strong className="text-foreground">Éditeur :</strong> {LEGAL.publisher}, {LEGAL.status.toLowerCase()}
                <br />
                SIREN : {LEGAL.siren}
                {LEGAL.address && (
                  <>
                    <br />
                    Adresse : {LEGAL.address}
                  </>
                )}
                {LEGAL.phone && (
                  <>
                    <br />
                    Téléphone : {LEGAL.phone}
                  </>
                )}
                <br />
                E-mail : {mail}
                <br />
                Directeur de la publication : {LEGAL.publisher}
              </p>
              <p>
                <strong className="text-foreground">Hébergement :</strong> {LEGAL.host.name}, {LEGAL.host.address} (
                <a href={LEGAL.host.url} className="underline underline-offset-4 hover:text-foreground">vercel.com</a>). Base de données
                hébergée par Neon, dans l&apos;Union européenne (Francfort).
              </p>
            </Section>
          </div>

          <p className="text-sm text-muted-foreground">
            <Link href="/support" className="underline underline-offset-4 hover:text-foreground">Aide et contact</Link>
          </p>
        </article>
      </main>
      <Footer />
    </div>
  );
}
