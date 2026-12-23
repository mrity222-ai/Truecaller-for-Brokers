import 'package:flutter/material.dart';

class AppTheme {
  static const Color background = Color(0xFFF5F6FC);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color inputBg = Color(0xFFF8F9FD);
  static const Color border = Color(0xFFE2E5F1);
  static const Color textPrimary = Color(0xFF171636);
  static const Color textSecondary = Color(0xFF64748B);
  static const Color indigoTop = Color(0xFF4338CA);
  static const Color indigoBottom = Color(0xFF3730A3);
  static const Color lavenderBg = Color(0xFFEAEBFA);
  static const Color successGreen = Color(0xFF15803D);
  static const Color dangerRed = Color(0xFFB91C1C);

  static BoxDecoration cardDecoration({double radius = 22}) => BoxDecoration(
        color: surface,
        borderRadius: BorderRadius.circular(radius),
        boxShadow: [
          BoxShadow(
            color: textPrimary.withValues(alpha: 0.06),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
        ],
      );

  static Widget primaryButton({
    required String label,
    required VoidCallback? onPressed,
    bool isLoading = false,
  }) {
    return Container(
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [indigoTop, indigoBottom],
        ),
        borderRadius: BorderRadius.circular(14),
        boxShadow: [
          BoxShadow(
            color: indigoBottom.withValues(alpha: 0.28),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: isLoading ? null : onPressed,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 18),
            child: Center(
              child: isLoading
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                    )
                  : Text(
                      label,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }

  static Widget secondaryButton({
    required String label,
    required VoidCallback? onPressed,
  }) {
    return Material(
      color: lavenderBg,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onPressed,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
          child: Center(
            child: Text(
              label,
              style: const TextStyle(
                color: indigoBottom,
                fontSize: 15,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ),
      ),
    );
  }

  static InputDecoration inputDecoration({String? hintText}) => InputDecoration(
        hintText: hintText,
        hintStyle: const TextStyle(color: textSecondary, fontSize: 14),
        filled: true,
        fillColor: surface,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: border),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: border),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: indigoTop, width: 1.5),
        ),
      );
}
