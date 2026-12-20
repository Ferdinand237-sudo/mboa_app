// Edge Function déclenchée par des Database Webhooks Supabase (net.http_post
// depuis des triggers SQL) sur INSERT dans public.messages, ainsi que sur
// public.demandes_compte et public.signalements (diffusion à tous les
// admins) — envoie une notification push mobile (Firebase Cloud Messaging)
// et, depuis l'ajout du Web Push, une notification push navigateur à tout
// abonnement enregistré dans public.push_subscriptions (voir migration
// 20260806000000_push_subscriptions_web.sql et src/lib/push-subscribe.ts
// côté web).
//
// Secrets requis (à configurer dans le dashboard Supabase, Edge Functions
// > send-notification > Secrets, ou via `supabase secrets set`) :
//   FIREBASE_PROJECT_ID           id du projet Firebase
//   FIREBASE_SERVICE_ACCOUNT_JSON contenu complet du fichier de clé de
//                                 service (compte de service) téléchargé
//                                 depuis Firebase > Paramètres du projet
//                                 > Comptes de service
//   VAPID_PUBLIC_KEY              clé publique VAPID (même valeur que
//                                 NEXT_PUBLIC_VAPID_PUBLIC_KEY côté web)
//   VAPID_PRIVATE_KEY             clé privée VAPID (jamais exposée au web)
//   VAPID_SUBJECT                 contact du type mailto: ou https://,
//                                 exigé par la spec Web Push
//   WEBHOOK_SHARED_SECRET         même valeur que le secret Vault
//                                 webhook_shared_secret lu par les triggers
//                                 SQL qui appellent cette fonction (sinon
//                                 n'importe qui peut POSTer un payload
//                                 forgé sur l'URL publique de la fonction)

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { GoogleAuth } from "npm:google-auth-library@9";
import webpush from "npm:web-push@3";

const WEBHOOK_SHARED_SECRET = (Deno.env.get("WEBHOOK_SHARED_SECRET") ?? "").trim();

const FIREBASE_PROJECT_ID = Deno.env.get("FIREBASE_PROJECT_ID") ?? "";
const FIREBASE_SERVICE_ACCOUNT = JSON.parse(
  Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") ?? "{}",
);

// .trim() : un copier-coller depuis le dashboard ajoute facilement un
// espace ou un saut de ligne en bout de valeur, que web-push refuse
// ("Vapid public key should be 65 bytes long when decoded").
const VAPID_PUBLIC_KEY = (Deno.env.get("VAPID_PUBLIC_KEY") ?? "").trim();
const VAPID_PRIVATE_KEY = (Deno.env.get("VAPID_PRIVATE_KEY") ?? "").trim();
const VAPID_SUBJECT = (Deno.env.get("VAPID_SUBJECT") ?? "").trim();
const WEB_PUSH_ACTIF = VAPID_PUBLIC_KEY !== "" && VAPID_PRIVATE_KEY !== "" && VAPID_SUBJECT !== "";

// TODO(diagnostic temporaire) : dump de la clé publique VAPID telle que lue
// par CETTE instance (longueur + codes de caractères aux extrémités), pour
// détecter un caractère invisible qui survivrait à .trim() et expliquer
// pourquoi certains appels échouent avec "65 bytes" et d'autres non.
console.error("VAPID_PUBLIC_KEY dump:", JSON.stringify({
  length: VAPID_PUBLIC_KEY.length,
  first10Codes: [...VAPID_PUBLIC_KEY.slice(0, 10)].map((c) => c.charCodeAt(0)),
  last10Codes: [...VAPID_PUBLIC_KEY.slice(-10)].map((c) => c.charCodeAt(0)),
  value: VAPID_PUBLIC_KEY,
}));

let vapidSetupOk = false;
if (WEB_PUSH_ACTIF) {
  try {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    vapidSetupOk = true;
  } catch (e) {
    // Une erreur ici ne doit jamais faire planter toute la fonction (FCM
    // mobile doit continuer à fonctionner même si les clés VAPID sont
    // mal configurées) : le Web Push est simplement désactivé.
    console.error("VAPID invalide, Web Push désactivé:", e);
  }
}
console.error("vapidSetupOk pour cette instance:", vapidSetupOk);
// redeploy-marker: force un cold start pour relire les secrets mis à jour (v3)

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

async function obtenirJetonAcces(): Promise<string> {
  const auth = new GoogleAuth({
    credentials: FIREBASE_SERVICE_ACCOUNT,
    scopes: ["https://www.googleapis.com/auth/firebase.messaging"],
  });
  const client = await auth.getClient();
  const token = await client.getAccessToken();
  return token.token as string;
}

async function envoyerPush(
  fcmToken: string,
  titre: string,
  corps: string,
  data: Record<string, string> = {},
) {
  const jeton = await obtenirJetonAcces();
  const res = await fetch(
    `https://fcm.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jeton}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: fcmToken,
          notification: { title: titre, body: corps },
          data,
          android: { priority: "high" },
        },
      }),
    },
  );
  return res.json();
}

// Envoie à tous les abonnements Web Push d'un utilisateur (un par
// navigateur/appareil abonné). Un abonnement expiré/révoqué (410/404) est
// supprimé pour ne pas être retenté indéfiniment.
async function envoyerWebPushUtilisateur(
  userId: string,
  titre: string,
  corps: string,
  lien?: string,
) {
  if (!WEB_PUSH_ACTIF || !vapidSetupOk) return [];

  const { data: abonnements } = await supabaseAdmin
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", userId);

  const payload = JSON.stringify({ title: titre, body: corps, url: lien ?? "/" });

  const resultats = [];
  for (const abonnement of abonnements ?? []) {
    try {
      // TODO(diagnostic temporaire) : inspecter le JWT VAPID réellement
      // généré (aud/sub/exp/alg) avant envoi, pour confirmer si Apple rejette
      // à cause d'une réclamation invalide plutôt qu'un problème réseau.
      try {
        const details = webpush.generateRequestDetails(
          { endpoint: abonnement.endpoint, keys: { p256dh: abonnement.p256dh, auth: abonnement.auth } },
          payload,
          {
            vapidDetails: {
              subject: VAPID_SUBJECT,
              publicKey: VAPID_PUBLIC_KEY,
              privateKey: VAPID_PRIVATE_KEY,
            },
          },
        );
        console.error("VAPID headers diagnostic:", JSON.stringify({
          headersKeys: Object.keys(details.headers),
          authorization: details.headers.Authorization,
          endpoint: abonnement.endpoint,
          vapidSubjectUsed: VAPID_SUBJECT,
          vapidPublicKeyLength: VAPID_PUBLIC_KEY.length,
          now: new Date().toISOString(),
        }));
      } catch (diagErr) {
        console.error("Impossible de générer le détail de requête pour diagnostic:", String(diagErr));
      }

      await webpush.sendNotification(
        {
          endpoint: abonnement.endpoint,
          keys: { p256dh: abonnement.p256dh, auth: abonnement.auth },
        },
        payload,
      );
      resultats.push({ endpoint: abonnement.endpoint, sent: true });
    } catch (e) {
      const err = e as { statusCode?: number; body?: string; headers?: unknown };
      // TODO(diagnostic temporaire) : remonter le détail complet de l'échec
      // Apple Web Push (statusCode/body masqués par String(e)), à retirer une
      // fois la cause confirmée.
      console.error("Web Push échec:", JSON.stringify({
        statusCode: err.statusCode,
        body: err.body,
        headers: err.headers,
        message: String(e),
      }));
      if (err.statusCode === 404 || err.statusCode === 410) {
        await supabaseAdmin.from("push_subscriptions").delete().eq("endpoint", abonnement.endpoint);
      }
      resultats.push({
        endpoint: abonnement.endpoint,
        sent: false,
        error: String(e),
        statusCode: err.statusCode,
        body: err.body,
      });
    }
  }
  return resultats;
}

// Point d'entrée unique pour notifier un utilisateur : FCM mobile (si
// fcm_token enregistré) + Web Push navigateur (si abonnements enregistrés),
// en parallèle.
async function notifierUtilisateur(
  userId: string,
  titre: string,
  corps: string,
  data: Record<string, string> = {},
) {
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("fcm_token")
    .eq("id", userId)
    .single();

  const [fcm, webPush] = await Promise.all([
    user?.fcm_token ? envoyerPush(user.fcm_token, titre, corps, data) : Promise.resolve(null),
    envoyerWebPushUtilisateur(userId, titre, corps, data.conversation_id ? `/chat/${data.conversation_id}` : data.lien),
  ]);

  return { fcm, webPush, envoye: !!fcm || webPush.some((r) => r.sent) };
}

// Diffusion à tous les administrateurs (même principe que le push
// individuel, un envoi par admin, FCM + Web Push).
async function notifierTousAdmins(
  titre: string,
  corps: string,
  data: Record<string, string> = {},
) {
  // role='admin' OU privilège superposé est_admin (voir refonte des rôles,
  // HISTORIQUE_PROJET_MBOA.md §4.9) — un filtre role seul manquait tout
  // admin par privilège, jamais notifié par push.
  const { data: admins } = await supabaseAdmin
    .from("users")
    .select("id")
    .or("role.eq.admin,est_admin.eq.true");

  const resultats = [];
  for (const admin of admins ?? []) {
    resultats.push(await notifierUtilisateur(admin.id, titre, corps, data));
  }
  return resultats;
}

async function gererNouveauMessage(record: Record<string, unknown>) {
  const conversationId = record.conversation_id;
  const expediteurId = record.expediteur_id as string;
  const texte = String(record.texte ?? "");
  const corps = texte.length > 100 ? `${texte.slice(0, 100)}…` : texte;

  const { data: conversation } = await supabaseAdmin
    .from("conversations")
    .select("participants, is_support, assigned_admin_id")
    .eq("id", conversationId)
    .single();

  const participants: string[] = conversation?.participants ?? [];
  const destinataireId = participants.find((id) => id !== expediteurId);

  // Conversation Assistant Mboa : participants ne contient que l'étudiant,
  // donc un message envoyé par l'étudiant lui-même ne trouve "personne
  // d'autre" via la logique habituelle. Route vers l'admin déjà assigné, ou
  // diffuse à tous les admins tant que personne n'a répondu.
  if (!destinataireId && conversation?.is_support) {
    const { data: expediteur } = await supabaseAdmin.from("users").select(
      "nom",
    ).eq("id", expediteurId).single();
    const titre = `💬 ${expediteur?.nom ?? "Un étudiant"} (Assistant Mboa)`;
    const data = { type: "message", conversation_id: String(conversationId) };

    if (conversation.assigned_admin_id) {
      const resultat = await notifierUtilisateur(conversation.assigned_admin_id, titre, corps, data);
      if (!resultat.envoye) return { skipped: "no_token" };
      return { sent: true, resultat };
    }
    const resultats = await notifierTousAdmins(titre, corps, data);
    return { sent: true, resultats };
  }

  if (!destinataireId) return { skipped: "no_recipient" };

  const { data: expediteur } = await supabaseAdmin
    .from("users")
    .select("nom")
    .eq("id", expediteurId)
    .single();

  const resultat = await notifierUtilisateur(
    destinataireId,
    expediteur?.nom ?? "Nouveau message",
    corps,
    { type: "message", conversation_id: String(conversationId) },
  );
  if (!resultat.envoye) return { skipped: "no_token" };
  return { sent: true, resultat };
}

async function gererNouvelleDemandeCompte(record: Record<string, unknown>) {
  const nom = String(record.nom ?? "Un utilisateur");
  const typeActivite = String(record.type_activite ?? "vendeur");
  const resultats = await notifierTousAdmins(
    "📨 Nouvelle demande de compte",
    `${nom} souhaite devenir ${typeActivite}`,
    { type: "demande", lien: "/admin/demandes", demande_id: String(record.id) },
  );
  return { sent: true, resultats };
}

async function gererNouveauSignalement(record: Record<string, unknown>) {
  const estIa = record.raison === "detection_ia";
  const resultats = await notifierTousAdmins(
    estIa ? "🤖 Détection IA — annonce à vérifier" : "🚩 Nouveau signalement",
    String(record.description ?? record.raison ?? "À vérifier"),
    { type: "signalement", lien: "/admin/signalements", signalement_id: String(record.id) },
  );
  return { sent: true, resultats };
}

serve(async (req) => {
  if (!WEBHOOK_SHARED_SECRET || req.headers.get("x-webhook-secret") !== WEBHOOK_SHARED_SECRET) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }

  try {
    const payload = await req.json();
    // Le trigger SQL envoie { table, record }.
    const table: string | undefined = payload.table;
    const record = payload.record ?? payload;

    let resultat: Record<string, unknown>;
    if (table === "demandes_compte") {
      resultat = await gererNouvelleDemandeCompte(record);
    } else if (table === "signalements") {
      resultat = await gererNouveauSignalement(record);
    } else {
      resultat = await gererNouveauMessage(record);
    }

    return new Response(JSON.stringify(resultat), { status: 200 });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
    });
  }
});
