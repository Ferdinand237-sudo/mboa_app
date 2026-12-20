import { createClient } from "@/lib/supabase/client";

// Abonnement Web Push navigateur : complète le push FCM mobile (voir
// migration 20260806000000_push_subscriptions_web.sql et l'edge function
// send-notification) pour que web_push_fn couvre aussi la version web.

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

export function pushSupporte(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window &&
    VAPID_PUBLIC_KEY !== ""
  );
}

export async function estAbonneAuxPush(): Promise<boolean> {
  if (!pushSupporte()) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    const subscription = await registration?.pushManager.getSubscription();
    return !!subscription;
  } catch {
    return false;
  }
}

export async function activerNotificationsPush(
  userId: string,
): Promise<{ ok: boolean; erreur?: string }> {
  if (!pushSupporte()) return { ok: false, erreur: "API Push non supportée par ce navigateur." };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, erreur: `Permission navigateur refusée (${permission}).` };
  }

  try {
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      }));

    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      return { ok: false, erreur: "Abonnement navigateur incomplet (endpoint/clés manquants)." };
    }

    const supabase = createClient();
    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
        user_agent: navigator.userAgent,
      },
      { onConflict: "endpoint" },
    );
    if (error) return { ok: false, erreur: `Erreur base de données : ${error.message}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : String(e) };
  }
}

export async function desactiverNotificationsPush(): Promise<void> {
  if (!pushSupporte()) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;

    const supabase = createClient();
    await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
    await subscription.unsubscribe();
  } catch {
    // Pas grave si l'annulation échoue côté navigateur : la ligne restante
    // sera nettoyée au prochain envoi raté par l'edge function.
  }
}
