// Constantes métier — miroir de lib/core/constants/app_constants.dart
// Gardées synchronisées avec l'app Flutter : mêmes tables, mêmes règles.

export const APP_NAME = "Mboa";
export const APP_SLOGAN = "Ton premier ami dans une nouvelle ville";

// Domaine de production, utilisé par metadataBase (layout.tsx), le sitemap
// et robots.txt. NEXT_PUBLIC_SITE_URL permet de pointer vers un domaine
// personnalisé sans toucher au code le jour où un tel domaine est branché
// sur le projet Vercel (actuellement mboa-web.vercel.app uniquement).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://mboa-web.vercel.app").replace(/\/$/, "");


export const DEFAULT_VILLE = "Sangmelima";
export const DEFAULT_LAT = 2.9333;
export const DEFAULT_LNG = 11.9833;

export const TABLE_USERS = "users";
export const TABLE_LOGEMENTS = "logements";
export const TABLE_ARTICLES = "articles";
export const TABLE_AVIS = "avis";

export const BUCKET_LOGEMENTS = "logements";
export const BUCKET_ARTICLES = "articles";
export const BUCKET_PROFILS = "profils";
export const BUCKET_BOUTIQUES = "boutiques";

export const PAGE_SIZE = 10;
export const PAGE_SIZE_VISITEUR = 4;

export const TYPES_LOGEMENT = ["Chambre", "Studio", "Appartement"] as const;

export const EQUIPEMENTS: { label: string; icon: string }[] = [
  { label: "Wifi", icon: "📶" },
  { label: "Eau courante", icon: "🚿" },
  { label: "Électricité", icon: "💡" },
  { label: "Meublé", icon: "🪑" },
  { label: "Cuisine", icon: "🍳" },
  { label: "Salon", icon: "🛋" },
  { label: "Sécurité", icon: "🔒" },
  { label: "Parking", icon: "🚗" },
];

export const CATEGORIES_MARKET: { label: string; icon: string }[] = [
  { label: "Literie", icon: "🛏" },
  { label: "Mobilier", icon: "🪑" },
  { label: "Cuisine", icon: "🍳" },
  { label: "Électronique", icon: "💨" },
  { label: "Scolaire", icon: "📚" },
  { label: "Divers", icon: "📦" },
];

export const ETATS_ARTICLE = ["Neuf", "Très bon état", "Bon état", "Correct"] as const;

export const PRIX_MIN = 5000;
export const PRIX_MAX = 200000;

export const MAX_PHOTOS_LOGEMENT = 10;
export const MIN_PHOTOS_LOGEMENT = 3;
export const MAX_PHOTOS_ARTICLE = 5;
export const MIN_PHOTOS_ARTICLE = 1;

export const ROLE_VISITEUR = "visiteur";
export const ROLE_VENDEUR = "vendeur";
export const ROLE_ADMIN = "admin";
export const ROLE_AMBASSADEUR = "ambassadeur";

// Miroir de _categorieStyleProximite dans logement_detail_screen.dart.
export const CATEGORIE_STYLE_PROXIMITE: Record<string, { icon: string; color: string }> = {
  ecole: { icon: "🎓", color: "#2D6A4F" },
  hopital: { icon: "🏥", color: "#EF4444" },
  marche: { icon: "🛒", color: "#F4A261" },
  pharmacie: { icon: "💊", color: "#10B981" },
  eglise: { icon: "⛪", color: "#6B7280" },
  autre: { icon: "📍", color: "#1A1A2E" },
};

// Miroir de AppConstants.categoriesLieuxPublics (map_screen.dart).
export const CATEGORIES_LIEUX_PUBLICS: Record<string, { label: string; icon: string; color: string }> = {
  ecole: { label: "École", icon: "🎓", color: "#2D6A4F" },
  eglise: { label: "Église", icon: "⛪", color: "#F4A261" },
  hopital: { label: "Hôpital", icon: "🏥", color: "#EF4444" },
  marche: { label: "Marché", icon: "🛒", color: "#F4A261" },
  pharmacie: { label: "Pharmacie", icon: "💊", color: "#10B981" },
  commissariat: { label: "Commissariat", icon: "🚔", color: "#1A1A2E" },
  autre: { label: "Autre", icon: "📍", color: "#6B7280" },
};

// Miroir de AppConstants.rayonsRechercheKm.
export const RAYONS_RECHERCHE_KM = [0.5, 1, 1.5, 2, 3, 5];

// Miroir de AppConstants.typesJustificatif.
export const TYPES_JUSTIFICATIF = [
  "Carte Nationale d'Identité",
  "Passeport",
  "Titre de propriété",
  "Acte de vente",
  "Autre document officiel",
];

export const BUCKET_ATTESTATIONS = "attestations-proprietaires";
