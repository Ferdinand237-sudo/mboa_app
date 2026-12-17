import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/constants";

// Pages sans valeur SEO (privées, derrière connexion, ou sans contenu
// propre) : on les exclut explicitement plutôt que de laisser Google les
// découvrir et les indexer avec un contenu vide/générique. Le profil public
// /vendeur/[id] n'est PAS dans cette liste — contrairement aux pages de
// gestion ci-dessous, c'est du contenu public utile (annonces, avis).
const DISALLOW = [
  "/admin",
  "/ambassadeur",
  "/vendeur/publier",
  "/vendeur/annonces",
  "/vendeur/logements",
  "/vendeur/articles",
  "/profil",
  "/chat",
  "/notifications",
  "/parrainage",
  "/auth",
  "/mot-de-passe-oublie",
  "/reinitialiser-mot-de-passe",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: DISALLOW,
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
