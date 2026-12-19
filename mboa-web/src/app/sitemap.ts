import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { SITE_URL } from "@/lib/constants";

// Pages publiques sans paramètre dynamique. Les pages privées (admin,
// vendeur/publier, profil, chat...) sont volontairement absentes — voir
// aussi robots.ts, qui les exclut explicitement du crawl.
const STATIC_ROUTES: { path: string; priority: number; changeFrequency: "daily" | "weekly" }[] = [
  { path: "", priority: 1, changeFrequency: "daily" },
  { path: "/logements", priority: 0.9, changeFrequency: "daily" },
  { path: "/marketplace", priority: 0.9, changeFrequency: "daily" },
  { path: "/carte", priority: 0.6, changeFrequency: "weekly" },
  { path: "/contributeurs", priority: 0.6, changeFrequency: "weekly" },
  { path: "/register", priority: 0.5, changeFrequency: "weekly" },
  { path: "/register/etudiant", priority: 0.5, changeFrequency: "weekly" },
  { path: "/register/vendeur", priority: 0.4, changeFrequency: "weekly" },
];

// Client anonyme dédié : pas besoin des cookies de session (lib/supabase/server.ts)
// pour un sitemap, qui ne doit lister que du contenu public. Retourne null
// si les clés manquent (ex. déploiement Preview sans NEXT_PUBLIC_SUPABASE_*,
// configurées ici uniquement pour Production sur Vercel) plutôt que de
// laisser createClient lever "supabaseUrl is required." — une exception non
// rattrapée dans ce fichier fait planter next build dans son ensemble, bien
// au-delà du sitemap lui-même (vu en Preview sur la PR qui l'a introduit).
function clientPublic() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map(({ path, priority, changeFrequency }) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  }));

  const supabase = clientPublic();
  if (!supabase) {
    console.error("sitemap: NEXT_PUBLIC_SUPABASE_URL/ANON_KEY manquantes, sitemap limité aux pages statiques");
    return staticEntries;
  }

  // Même filtre que partout ailleurs sur le site (voir lib/data/logements.ts,
  // lib/data/articles.ts) : seules les annonces publiées doivent apparaître
  // — jamais une annonce suspendue ou encore en modération. Un logement
  // "loué" reste public (avec un tampon) donc reste indexable.
  const [{ data: logements, error: erreurLogements }, { data: articles, error: erreurArticles }] = await Promise.all([
    supabase
      .from("logements")
      .select("id, date_publication")
      .in("statut", ["disponible", "loue"])
      .eq("statut_moderation", "publie"),
    supabase
      .from("articles")
      .select("id, date_publication")
      .eq("statut", "disponible")
      .eq("statut_moderation", "publie"),
  ]);
  if (erreurLogements) console.error("sitemap: échec requête logements", erreurLogements);
  if (erreurArticles) console.error("sitemap: échec requête articles", erreurArticles);

  const logementEntries: MetadataRoute.Sitemap = (logements ?? []).map((l) => ({
    url: `${SITE_URL}/logements/${l.id}`,
    lastModified: l.date_publication ? new Date(l.date_publication) : undefined,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const articleEntries: MetadataRoute.Sitemap = (articles ?? []).map((a) => ({
    url: `${SITE_URL}/marketplace/${a.id}`,
    lastModified: a.date_publication ? new Date(a.date_publication) : undefined,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticEntries, ...logementEntries, ...articleEntries];
}
