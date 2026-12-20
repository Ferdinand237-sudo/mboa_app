// Service worker Web Push : reçoit les notifications envoyées par l'edge
// function send-notification (voir supabase/functions/send-notification)
// pendant que l'onglet est fermé ou en arrière-plan, et route le clic vers
// l'écran concerné (lien calculé côté serveur, même logique que la table
// notifications — voir src/lib/data/notifications.ts).

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Mboa", body: event.data ? event.data.text() : "" };
  }

  const titre = payload.title || "Mboa";
  const options = {
    body: payload.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: payload.url || "/" },
  };

  event.waitUntil(self.registration.showNotification(titre, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.endsWith(url) && "focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
      return undefined;
    }),
  );
});
