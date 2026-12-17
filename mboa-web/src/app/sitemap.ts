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
// pour un sitemap, qui ne doit lister que du contenu public.
function clientPublic() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = clientPublic();

  // Même filtre que partout ailleurs sur le site (voir lib/data/logements.ts,
  // lib/data/articles.ts) : seules les annonces publiées et disponibles
  // doivent apparaître — jamais une annonce suspendue ou encore en modération.
  const [{ data: logements, error: erreurLogements }, { data: articles, error: erreurArticles }] = await Promise.all([
    supabase
      .from("logements")
      .select("id, date_publication")
      .eq("statut", "disponible")
      .eq("statut_moderation", "publie"),
    supabase
      .from("articles")
      .select("id, date_publication")
      .eq("statut", "disponible")
      .eq("statut_moderation", "publie"),
  ]);
  if (erreurLogements) console.error("sitemap: échec requête logements", erreurLogements);
  if (erreurArticles) console.error("sitemap: échec requête articles", erreurArticles);

  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map(({ path, priority, changeFrequency }) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  }));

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
