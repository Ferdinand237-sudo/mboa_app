import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Tampon "DÉJÀ LOUÉ" façon cachet, collé sur la photo d'un logement loué.
/// Le logement reste visible publiquement (contrairement au statut
/// "suspendu") mais affiche ce tampon pour signaler qu'il n'est plus dispo.
class StampDejaLoue extends StatelessWidget {
  final double size;

  const StampDejaLoue({super.key, this.size = 88});

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Transform.rotate(
        angle: -0.25,
        child: Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: Colors.black.withValues(alpha: 0.08),
            border: Border.all(
              color: MboaColors.danger.withValues(alpha: 0.85),
              width: size * 0.045,
            ),
          ),
          padding: EdgeInsets.all(size * 0.08),
          child: Container(
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(
                color: MboaColors.danger.withValues(alpha: 0.85),
                width: size * 0.025,
              ),
            ),
            child: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.star, color: MboaColors.danger.withValues(alpha: 0.85), size: size * 0.09),
                  Text(
                    'DÉJÀ',
                    style: TextStyle(
                      fontFamily: 'Poppins',
                      fontWeight: FontWeight.w800,
                      fontSize: size * 0.155,
                      letterSpacing: 0.5,
                      color: MboaColors.danger.withValues(alpha: 0.85),
                      height: 1.0,
                    ),
                  ),
                  Text(
                    'LOUÉ',
                    style: TextStyle(
                      fontFamily: 'Poppins',
                      fontWeight: FontWeight.w800,
                      fontSize: size * 0.17,
                      letterSpacing: 0.5,
                      color: MboaColors.danger.withValues(alpha: 0.85),
                      height: 1.0,
                    ),
                  ),
                  Icon(Icons.star, color: MboaColors.danger.withValues(alpha: 0.85), size: size * 0.09),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
