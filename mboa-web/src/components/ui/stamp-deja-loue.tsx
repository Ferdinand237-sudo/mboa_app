// Miroir de StampDejaLoue (lib/core/widgets/stamp_deja_loue.dart) : tampon
// "DÉJÀ LOUÉ" collé sur la photo d'un logement loué. Le logement reste
// visible publiquement (contrairement au statut "suspendu") mais affiche ce
// tampon pour signaler qu'il n'est plus disponible.
export function StampDejaLoue({ size = 88 }: { size?: number }) {
  return (
    <div
      className="pointer-events-none flex items-center justify-center rounded-full bg-black/10"
      style={{
        width: size,
        height: size,
        transform: "rotate(-14deg)",
        border: `${size * 0.045}px solid rgba(220,38,38,0.85)`,
      }}
    >
      <div
        className="flex flex-col items-center justify-center rounded-full"
        style={{
          width: size * 0.84,
          height: size * 0.84,
          border: `${size * 0.025}px solid rgba(220,38,38,0.85)`,
        }}
      >
        <span style={{ fontSize: size * 0.09, color: "rgba(220,38,38,0.85)" }}>★</span>
        <span
          className="font-extrabold leading-none tracking-wide"
          style={{ fontSize: size * 0.155, color: "rgba(220,38,38,0.85)" }}
        >
          DÉJÀ
        </span>
        <span
          className="font-extrabold leading-none tracking-wide"
          style={{ fontSize: size * 0.17, color: "rgba(220,38,38,0.85)" }}
        >
          LOUÉ
        </span>
        <span style={{ fontSize: size * 0.09, color: "rgba(220,38,38,0.85)" }}>★</span>
      </div>
    </div>
  );
}
