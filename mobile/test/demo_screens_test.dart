// Opens every screen of the demo build on a small phone and fails on any
// exception, including text that does not fit. Skipped for the live build,
// which has no demo.
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:beelapay_mobile/core/router/app_router.dart';
import 'package:beelapay_mobile/core/security/app_lock_controller.dart';
import 'package:beelapay_mobile/core/storage/app_preferences.dart';
import 'package:beelapay_mobile/demo/demo_mode.dart';
import 'package:beelapay_mobile/demo/demo_store.dart';
import 'package:beelapay_mobile/features/business/business_screens.dart';
import 'package:beelapay_mobile/features/money/money_screens.dart';
import 'package:beelapay_mobile/features/services/flows.dart';
import 'package:beelapay_mobile/features/services/services_screen.dart';
import 'package:beelapay_mobile/main.dart';

const _pages = ['/', '/wallet', '/wallet/w-ssp', '/family', '/cards', '/profile', '/services', '/add-money', '/receive-money', '/send-money', '/beneficiaries', '/transactions', '/notifications', '/savings', '/fx', '/kyc', '/security', '/help', '/merchants/pay?ref=KONYO-0182', '/scan', '/business', '/business/sales', '/business/stock', '/business/more', '/business/charge', '/agent', '/agent/history', '/agent/earnings', '/agent/more'];

void main() {
  // The real font, so that "does it fit" means something.
  setUpAll(() async {
    for (final weight in [400, 600, 700, 800]) {
      await (FontLoader('NotoSans')..addFont(rootBundle.load('assets/fonts/NotoSans-$weight.ttf'))).load();
    }
  });

  Future<ProviderContainer> open(WidgetTester tester) async {
    tester.view
      ..physicalSize = const Size(720, 1520)
      ..devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    SharedPreferences.setMockInitialValues({'beelapay.onboardingSeen': true});
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(ProviderScope(overrides: [appPreferencesProvider.overrideWithValue(AppPreferences(prefs))], child: const BeelapayApp()));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Open the demo account'));
    await _settle(tester);
    expect(find.text('Hello, Nyandeng'), findsOneWidget);
    return ProviderScope.containerOf(tester.element(find.byType(BeelapayApp)));
  }

  testWidgets('every demo screen opens and fits a small phone', (tester) async {
    final router = (await open(tester)).read(appRouterProvider);
    for (final page in [..._pages, for (final f in flows.keys) '/do/$f', for (final m in [...moneyScreens.keys, ...businessScreens.keys]) '/more/$m']) {
      router.go(page);
      await _settle(tester);
      expect(router.routerDelegate.currentConfiguration.uri.toString(), page, reason: 'did not stay on $page');
      expect(tester.takeException(), isNull, reason: page);
      if (find.byType(Scrollable).evaluate().isNotEmpty) await tester.drag(find.byType(Scrollable).first, const Offset(0, -900), warnIfMissed: false);
      await _settle(tester);
      expect(tester.takeException(), isNull, reason: '$page, scrolled');
    }
  }, skip: !demoMode);

  testWidgets('every service in the grid leads somewhere', (tester) async {
    for (final (_, name, to) in [...topServices, for (final g in allServices.values) ...g]) {
      final known = _pages.contains(to) || (to.startsWith('/do/') && flows.containsKey(to.substring(4))) || (to.startsWith('/more/') && moneyScreens.containsKey(to.substring(6)));
      expect(known, isTrue, reason: '$name goes to $to');
    }
  });

  testWidgets('a new customer signs up: details, code, PIN, then the account', (tester) async {
    tester.view
      ..physicalSize = const Size(720, 1520)
      ..devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    await tester.pumpWidget(ProviderScope(overrides: [appPreferencesProvider.overrideWithValue(AppPreferences(prefs))], child: const BeelapayApp()));
    await _settle(tester);
    Future<void> tap(String text) async {
      await tester.ensureVisible(find.text(text).last);
      await tester.pump();
      await tester.tap(find.text(text).last);
      await _settle(tester);
      expect(tester.takeException(), isNull, reason: 'after $text');
    }

    Future<void> type(String digits) async {
      for (final d in digits.split('')) {
        await tester.ensureVisible(find.widgetWithText(TextButton, d));
        await tester.pump();
        await tester.tap(find.widgetWithText(TextButton, d));
        await tester.pump();
      }
      await _settle(tester);
    }

    await tap('Create an account');
    await tap('Continue');
    expect(find.text('Enter your full name'), findsOneWidget);
    await tap('Fill in a sample person');
    await tap('Continue');
    expect(find.text('Enter the code'), findsOneWidget);
    await type('111111');
    expect(find.textContaining('That code is not right'), findsOneWidget);
    await tap('Send the code again');
    await type('247247');
    expect(find.text('Create your PIN'), findsOneWidget);
    await type('2580');
    expect(find.text('Enter it once more'), findsOneWidget);
    await type('2580');
    expect(find.text('Welcome, Mary'), findsOneWidget);
    await tap('Go to my account');
    expect(find.text('Hello, Mary'), findsOneWidget);

    // Signed out, a forgotten password, and back in.
    final container = ProviderScope.containerOf(tester.element(find.byType(BeelapayApp)));
    container.read(appRouterProvider).go('/profile');
    await _settle(tester);
    await tap('Sign out');
    expect(find.text('Sign in to your BeelaPay account.'), findsOneWidget);
    await tap('Forgot password?');
    await tester.enterText(find.byType(TextField), '+211 912 555 020');
    await tap('Send code');
    await tester.enterText(find.byType(TextField).first, '247247');
    await tester.enterText(find.byType(TextField).last, 'another-password');
    await tap('Save new password');
    expect(find.text('Password changed'), findsOneWidget);
    await tap('Sign in');
    await tap('Open the demo account');
    expect(find.text('Hello, Nyandeng'), findsOneWidget);

    // Left alone for a while: the PIN opens it again.
    container.read(appLockControllerProvider.notifier).lockNow();
    await _settle(tester);
    expect(find.text('Welcome back, Nyandeng'), findsOneWidget);
    await type('2580');
    expect(find.text('Hello, Nyandeng'), findsOneWidget);
  }, skip: !demoMode);

  testWidgets('buying electricity takes the money out of the wallet and shows a receipt', (tester) async {
    final container = await open(tester);
    final before = container.read(demoStoreProvider).balances['w-ssp']!;
    container.read(appRouterProvider).go('/do/electricity');
    await _settle(tester);
    await tester.tap(find.text('Continue'));
    await _settle(tester);
    for (var i = 0; i < 4; i++) {
      await tester.ensureVisible(find.widgetWithText(TextButton, '1'));
      await tester.tap(find.widgetWithText(TextButton, '1'));
      await tester.pump();
    }
    await _settle(tester);
    expect(find.text('Electricity bought'), findsOneWidget);
    expect(container.read(demoStoreProvider).balances['w-ssp'], before - 2000000);
    expect(container.read(demoStoreProvider).payments.first['title'], contains('Electricity'));
  }, skip: !demoMode);
}

/// Loading animations never settle, so give the demo's short delays a fixed time.
Future<void> _settle(WidgetTester tester) async {
  for (var i = 0; i < 12; i++) {
    await tester.pump(const Duration(milliseconds: 130));
  }
}
