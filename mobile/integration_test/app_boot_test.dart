// Integration-test smoke test: boots the real widget tree (BeelapayApp,
// real GoRouter, real theme) exactly as `main.dart` does, with
// SharedPreferences backed by its in-memory test double instead of the
// real platform channel. It does NOT hit the real backend — with no
// phone/password entered and no stored session, the app can only reach
// the splash screen and then the login screen, neither of which makes a
// network call on its own.
//
// NOTE ON RUNNING THIS TEST: `flutter test integration_test/` requires a
// connected device or emulator (unlike `flutter test`, which runs
// everything in the plain Dart VM) and the Flutter/Dart SDK itself. Both
// are unavailable in the sandbox this app was built in — see the root
// README's "Outstanding decisions" and
// documentation/17_Mobile_App_Implementation.md. This test is written to
// run correctly once a real Flutter environment with a device/emulator is
// available; it could not be executed here to confirm a pass.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:beelapay_mobile/core/storage/app_preferences.dart';
import 'package:beelapay_mobile/main.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('cold start with no stored session lands on the login screen', (tester) async {
    // Onboarding already seen, so bootstrap()'s result (unauthenticated,
    // no stored token) is what decides the landing screen, not the
    // first-launch onboarding gate.
    SharedPreferences.setMockInitialValues({'beelapay.onboardingSeen': true});
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [appPreferencesProvider.overrideWithValue(AppPreferences(prefs))],
        child: const BeelapayApp(),
      ),
    );

    // Splash screen first (bootstrap() finds no stored token).
    await tester.pump();
    expect(find.text('Beelapay'), findsWidgets);

    // Let bootstrap()/onboarding-check settle and the router redirect.
    await tester.pumpAndSettle(const Duration(seconds: 2));

    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.widgetWithText(ElevatedButton, 'Sign in'), findsOneWidget);
  });

  testWidgets('first launch (onboarding not yet seen) shows the onboarding carousel first', (tester) async {
    SharedPreferences.setMockInitialValues({}); // hasSeenOnboarding defaults to false
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [appPreferencesProvider.overrideWithValue(AppPreferences(prefs))],
        child: const BeelapayApp(),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 2));

    expect(find.text('Pounds and dollars in one app'), findsOneWidget);
    expect(find.text('Create an account'), findsOneWidget);
  });
}
