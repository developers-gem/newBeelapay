// A full app-boot smoke test that runs in the plain Dart VM (no device/
// emulator needed, unlike integration_test/app_boot_test.dart). Running
// `main.dart`'s real widget tree here means mocking out the one platform
// channel it touches before any screen is shown:
// flutter_secure_storage's method channel, read during
// `AuthController.bootstrap()` from the splash screen. SharedPreferences
// already ships an in-memory test double for exactly this purpose.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:beelapay_mobile/core/storage/app_preferences.dart';
import 'package:beelapay_mobile/main.dart';

void main() {
  const secureStorageChannel = MethodChannel('plugins.it_nomads.com/flutter_secure_storage');

  setUp(() {
    // Simulate "no session stored yet" for every secure-storage call
    // bootstrap() or SecureTokenStorage might make, without touching the
    // real platform keystore/keychain (unavailable in the Dart VM).
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(
      secureStorageChannel,
      (call) async {
        switch (call.method) {
          case 'read':
            return null;
          case 'readAll':
            return <String, String>{};
          default:
            return null;
        }
      },
    );
  });

  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger.setMockMethodCallHandler(secureStorageChannel, null);
  });

  testWidgets('cold start with onboarding already seen and no stored session '
      'lands on the login screen', (tester) async {
    SharedPreferences.setMockInitialValues({'beelapay.onboardingSeen': true});
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [appPreferencesProvider.overrideWithValue(AppPreferences(prefs))],
        child: const BeelapayApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.widgetWithText(ElevatedButton, 'Sign in'), findsOneWidget);
  });

  testWidgets('tapping "Create an account" navigates to the registration form', (tester) async {
    SharedPreferences.setMockInitialValues({'beelapay.onboardingSeen': true});
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [appPreferencesProvider.overrideWithValue(AppPreferences(prefs))],
        child: const BeelapayApp(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('New to BeelaPay? Create an account'));
    await tester.pumpAndSettle();

    expect(find.text('Create your account'), findsOneWidget);
  });

  testWidgets('first launch (onboarding not seen yet) shows onboarding before login', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [appPreferencesProvider.overrideWithValue(AppPreferences(prefs))],
        child: const BeelapayApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Pounds and dollars in one app'), findsOneWidget);
  });
}
