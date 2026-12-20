"use client";

import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import {
  activerNotificationsPush,
  desactiverNotificationsPush,
  estAbonneAuxPush,
  pushSupporte,
} from "@/lib/push-subscribe";

// Abonnement/désabonnement Web Push réel (voir lib/push-subscribe.ts) :
// remplace l'ancien bouton décoratif qui ne faisait que lire/écrire
// localStorage sans rien déclencher côté navigateur.
export function NotificationToggle({ userId }: { userId: string }) {
  const [value, setValue] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    estAbonneAuxPush().then(setValue);
  }, []);

  async function toggle(next: boolean) {
    if (!pushSupporte() || loading) return;
    setLoading(true);
    if (next) {
      const resultat = await activerNotificationsPush(userId);
      setValue(resultat.ok);
      if (!resultat.ok) {
        console.error("Échec de l'activation des notifications push:", resultat.erreur);
      }
    } else {
      await desactiverNotificationsPush();
      setValue(false);
    }
    setLoading(false);
  }

  return <Switch checked={value} onChange={toggle} disabled={loading} />;
}
