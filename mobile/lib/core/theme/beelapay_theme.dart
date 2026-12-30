import 'package:flutter/material.dart';

/// The logo's indigo and the website's mint. The web app uses the same values
/// (web/packages/shared/src/design-tokens.js); change both together.
class BeelapayColors {
  BeelapayColors._();

  static const indigo950 = Color(0xFF1B1740);
  static const indigo900 = Color(0xFF221A5E);
  static const indigo800 = Color(0xFF292070);
  static const indigo700 = Color(0xFF30257F); // the logo colour: buttons, links, headers
  static const indigo500 = Color(0xFF5E51B8);
  static const indigo100 = Color(0xFFEEECF9);

  static const mint = Color(0xFFAEF0CF); // the accent, always with dark text or on indigo
  static const mint100 = Color(0xFFDDF8EA);
  static const mintInk = Color(0xFF0A6B45); // money in, done

  static const surface0 = Color(0xFFFFFFFF);
  static const surface50 = Color(0xFFF8F7FD);
  static const surface100 = Color(0xFFEEECF9);
  static const surface200 = Color(0xFFE4E1F4);

  static const ink900 = Color(0xFF1B1740);
  static const ink700 = Color(0xFF3B3663);
  static const ink500 = Color(0xFF66618A);
  static const ink300 = Color(0xFFD5D1EC);
  static const ink100 = Color(0xFFF1EFFA);

  static const success = Color(0xFF0A6B45);
  static const warning = Color(0xFF9A5B00);
  static const danger = Color(0xFFB3123A);
  static const info = Color(0xFF30257F);
}

class BeelapayGradients {
  BeelapayGradients._();

  static const hero = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [BeelapayColors.indigo700, BeelapayColors.indigo900],
  );

  static const bright = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [BeelapayColors.indigo500, BeelapayColors.indigo700],
  );
}

class BeelapaySpacing {
  BeelapaySpacing._();
  static const xs = 4.0;
  static const sm = 8.0;
  static const md = 16.0;
  static const lg = 24.0;
  static const xl = 32.0;
  static const xxl = 48.0;
}

class BeelapayRadii {
  BeelapayRadii._();
  static const sm = 10.0;
  static const md = 16.0;
  static const lg = 22.0;
  static const pill = 999.0;
}

class BeelapayTheme {
  BeelapayTheme._();

  static ThemeData light() {
    final base = ThemeData(useMaterial3: true, fontFamily: 'NotoSans', brightness: Brightness.light, colorSchemeSeed: BeelapayColors.indigo700);
    final textTheme = base.textTheme.copyWith(
      headlineLarge: base.textTheme.headlineLarge?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.5),
      headlineMedium: base.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w800, letterSpacing: -0.4),
      headlineSmall: base.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w700, letterSpacing: -0.2),
      titleLarge: base.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700),
      titleMedium: base.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
      bodyLarge: base.textTheme.bodyLarge?.copyWith(height: 1.35),
      bodyMedium: base.textTheme.bodyMedium?.copyWith(height: 1.35, color: BeelapayColors.ink700),
      labelLarge: base.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700, letterSpacing: 0.2),
    );

    return base.copyWith(
      scaffoldBackgroundColor: BeelapayColors.surface50,
      textTheme: textTheme,
      colorScheme: base.colorScheme.copyWith(
        primary: BeelapayColors.indigo700,
        onPrimary: Colors.white,
        secondary: BeelapayColors.indigo500,
        surface: BeelapayColors.surface0,
        error: BeelapayColors.danger,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: BeelapayColors.indigo700,
        foregroundColor: Colors.white,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(color: Colors.white, fontFamily: 'NotoSans', fontSize: 18, fontWeight: FontWeight.w700),
        iconTheme: IconThemeData(color: Colors.white),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: BeelapayColors.indigo700,
          foregroundColor: Colors.white,
          disabledBackgroundColor: BeelapayColors.ink300,
          disabledForegroundColor: BeelapayColors.ink500,
          minimumSize: const Size.fromHeight(52),
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(BeelapayRadii.sm)),
          textStyle: const TextStyle(fontFamily: 'NotoSans', fontWeight: FontWeight.w700, fontSize: 16),
          elevation: 0,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: BeelapayColors.indigo900,
          side: const BorderSide(color: BeelapayColors.ink300),
          minimumSize: const Size.fromHeight(52),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(BeelapayRadii.sm)),
          textStyle: const TextStyle(fontFamily: 'NotoSans', fontWeight: FontWeight.w700, fontSize: 16),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: BeelapayColors.indigo700,
          textStyle: const TextStyle(fontFamily: 'NotoSans', fontWeight: FontWeight.w700),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: BeelapayColors.surface0,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(BeelapayRadii.sm),
          borderSide: const BorderSide(color: BeelapayColors.ink300),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(BeelapayRadii.sm),
          borderSide: const BorderSide(color: BeelapayColors.ink300),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(BeelapayRadii.sm),
          borderSide: const BorderSide(color: BeelapayColors.indigo700, width: 2),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(BeelapayRadii.sm),
          borderSide: const BorderSide(color: BeelapayColors.danger),
        ),
      ),
      cardTheme: CardThemeData(
        color: BeelapayColors.surface0,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(BeelapayRadii.md),
          side: const BorderSide(color: BeelapayColors.surface200),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: BeelapayColors.indigo700,
          foregroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(BeelapayRadii.sm)),
          textStyle: const TextStyle(fontFamily: 'NotoSans', fontWeight: FontWeight.w700),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(backgroundColor: Colors.white, surfaceTintColor: Colors.transparent),
      dialogTheme: const DialogThemeData(backgroundColor: Colors.white, surfaceTintColor: Colors.transparent),
      dividerTheme: const DividerThemeData(color: BeelapayColors.surface200, thickness: 1),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: BeelapayColors.surface0,
        selectedItemColor: BeelapayColors.indigo700,
        unselectedItemColor: BeelapayColors.ink500,
        type: BottomNavigationBarType.fixed,
        elevation: 8,
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: BeelapayColors.indigo900,
        contentTextStyle: const TextStyle(fontFamily: 'NotoSans', color: Colors.white),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(BeelapayRadii.sm)),
      ),
    );
  }
}
