import 'package:beelapay_mobile/features/cards/application/cards_providers.dart';
import 'package:beelapay_mobile/features/cards/data/cards_api.dart';
import 'package:beelapay_mobile/features/cards/presentation/cards_screen.dart';
import 'package:beelapay_mobile/features/savings/application/savings_providers.dart';
import 'package:beelapay_mobile/features/savings/data/savings_api.dart';
import 'package:beelapay_mobile/features/savings/presentation/savings_screen.dart';
import 'package:beelapay_mobile/features/wallet/application/wallet_providers.dart';
import 'package:beelapay_mobile/features/wallet/data/wallet_api.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

class _MockCardsApi extends Mock implements CardsApi {}

class _MockSavingsApi extends Mock implements SavingsApi {}

class _MockWalletApi extends Mock implements WalletApi {}

Map<String, dynamic> _card([Map<String, dynamic> changes = const {}]) => {
      'id': 'c1', 'type': 'anaya', 'productName': 'Anaya Card', 'isHolder': true, 'currency': 'SSP', 'nameOnCard': 'Anaya', //
      'last4': '1234', 'status': 'active', 'frozenBy': null, 'dailyLimitMinor': '0', 'monthlyLimitMinor': '0', ...changes,
    };

Map<String, dynamic> _products({bool verified = true}) => {
      'identityVerified': verified,
      'sandbox': true,
      'oneTimeFeeMinor': {'SSP': '212500', 'USD': '0'},
      'priceMinor': {'SSP': '708333', 'USD': '547'},
      'products': [
        for (final (type, name) in const [
          ('anaya', 'Anaya Card'),
          ('personal', 'Personal Card'),
          ('entrepreneurs', 'Entrepreneurs Card'),
          ('family', 'Family Card'),
        ])
          {
            'type': type,
            'name': name,
            'description': 'About it.',
            'sources': [
              if (type == 'personal') {'sourceId': 'w1', 'currency': 'SSP', 'label': 'SSP wallet'},
            ],
          },
      ],
    };

void main() {
  late _MockCardsApi cards;
  late _MockSavingsApi savings;
  late _MockWalletApi wallets;

  setUp(() {
    cards = _MockCardsApi();
    savings = _MockSavingsApi();
    wallets = _MockWalletApi();
  });

  Future<void> show(WidgetTester tester, Widget screen) async {
    tester.view.physicalSize = const Size(400, 2600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(ProviderScope(
      overrides: [
        cardsApiProvider.overrideWithValue(cards),
        savingsApiProvider.overrideWithValue(savings),
        walletApiProvider.overrideWithValue(wallets),
      ],
      child: MaterialApp(home: screen),
    ));
    await tester.pumpAndSettle();
  }

  Future<void> showCards(WidgetTester tester, List<Map<String, dynamic>> list, {bool verified = true}) {
    when(() => cards.listCards()).thenAnswer((_) async => list);
    when(() => cards.getProducts()).thenAnswer((_) async => _products(verified: verified));
    return show(tester, const CardsScreen());
  }

  testWidgets('offers all four cards and orders one, stating the price and the one-time fee first', (tester) async {
    when(() => cards.order(type: 'personal', sourceId: 'w1', currency: 'SSP', priceMinor: '708333', pin: '1234')).thenAnswer((_) async {});
    await showCards(tester, []);
    for (final name in ['Anaya Card', 'Personal Card', 'Entrepreneurs Card', 'Family Card']) {
      expect(find.text(name), findsOneWidget);
    }
    await tester.tap(find.text('Order')); // only the personal card has money to spend from
    await tester.pumpAndSettle();
    expect(find.textContaining('The card costs 7,083.33 SSP, paid once from your own SSP wallet'), findsOneWidget);
    expect(find.textContaining('one-time fee of 2,125.00 SSP'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), '12');
    await tester.tap(find.text('Order card'));
    await tester.pumpAndSettle();
    expect(find.textContaining('4 to 6 digit'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField), '1234');
    await tester.tap(find.text('Order card'));
    await tester.pumpAndSettle();
    verify(() => cards.order(type: 'personal', sourceId: 'w1', currency: 'SSP', priceMinor: '708333', pin: '1234')).called(1);
  });

  testWidgets('cannot order before identity is verified', (tester) async {
    await showCards(tester, [], verified: false);
    expect(find.text('Verify your identity first'), findsOneWidget);
    expect(tester.widget<FilledButton>(find.byType(FilledButton)).onPressed, isNull);
  });

  testWidgets('freezes in one tap and sets an allowance', (tester) async {
    when(() => cards.freeze('c1')).thenAnswer((_) async {});
    when(() => cards.setLimits('c1', dailyLimitMinor: '5000', monthlyLimitMinor: '20050', pin: '1234')).thenAnswer((_) async {});
    await showCards(tester, [_card()]);
    expect(find.textContaining('Spending is off'), findsOneWidget);
    await tester.tap(find.text('Freeze'));
    await tester.pumpAndSettle();
    verify(() => cards.freeze('c1')).called(1);

    await tester.tap(find.text('Limits'));
    await tester.pumpAndSettle();
    final boxes = find.byType(TextFormField);
    await tester.enterText(boxes.at(0), '50');
    await tester.enterText(boxes.at(1), '200.5');
    await tester.enterText(boxes.at(2), '1234');
    await tester.tap(find.text('Save limits'));
    await tester.pumpAndSettle();
    verify(() => cards.setLimits('c1', dailyLimitMinor: '5000', monthlyLimitMinor: '20050', pin: '1234')).called(1);
  });

  testWidgets('only offers to lift a freeze that is theirs to lift', (tester) async {
    await showCards(tester, [_card({'status': 'frozen', 'frozenBy': 'admin'})]);
    expect(find.text('Unfreeze'), findsNothing);
    expect(find.textContaining('contact support'), findsOneWidget);
  });

  testWidgets('shows interest, and saves every month from their own wallet', (tester) async {
    Map<String, dynamic>? plan;
    when(() => savings.list()).thenAnswer((_) async => [
          {'id': 's1', 'childName': 'Anaya', 'goalName': 'School fees', 'currency': 'SSP', 'savedMinor': '18000000', 'targetMinor': null, 'cardId': null, //
            'interestBps': 350, 'interestMinor': '45000', 'automatic': plan},
        ]);
    when(() => wallets.listWallets()).thenAnswer((_) async => [
          {'id': 'family', 'currency': 'SSP', 'status': 'active', 'visibility': 'shared'},
          {'id': 'w1', 'currency': 'SSP', 'status': 'active', 'visibility': 'private'},
        ]);
    when(() => savings.setAutomatic('s1', sourceWalletId: 'w1', amountMinor: '50000', dayOfMonth: 5, pin: '1234')).thenAnswer((_) async {
      plan = {'amountMinor': '50000', 'dayOfMonth': 5, 'nextRunOn': '2027-03-05', 'lastRunOn': '2027-02-05', 'lastProblem': 'There was not enough money'};
    });
    when(() => savings.stopAutomatic('s1')).thenAnswer((_) async => plan = null);
    await show(tester, const SavingsScreen());
    expect(find.text('Earns 3.5% a year. 450.00 SSP interest so far.'), findsOneWidget);

    await tester.tap(find.text('Save automatically'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).at(0), '500');
    await tester.enterText(find.byType(TextFormField).at(1), '32');
    await tester.enterText(find.byType(TextFormField).at(2), '1234');
    await tester.tap(find.text('Save every month').last);
    await tester.pumpAndSettle();
    expect(find.text('Enter a day from 1 to 31.'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField).at(1), '5');
    await tester.tap(find.text('Save every month').last);
    await tester.pumpAndSettle();
    expect(find.text('500.00 SSP every month. Next on 2027-03-05.'), findsOneWidget);
    expect(find.text('Missed on 2027-02-05: There was not enough money'), findsOneWidget);
    await tester.tap(find.text('Stop automatic saving'));
    await tester.pumpAndSettle();
    expect(find.text('Save automatically'), findsOneWidget);
  });

  testWidgets('adds money to savings, retrying with the same key', (tester) async {
    when(() => savings.list()).thenAnswer((_) async => [
          {'id': 's1', 'childName': 'Anaya', 'goalName': 'School fees', 'currency': 'SSP', 'savedMinor': '18000000', 'targetMinor': '45000000', 'cardId': null},
        ]);
    when(() => wallets.listWallets()).thenAnswer((_) async => [
          {'id': 'family', 'currency': 'SSP', 'status': 'active', 'visibility': 'shared'},
          {'id': 'w1', 'currency': 'SSP', 'status': 'active', 'visibility': 'private'},
        ]);
    final keys = <String>[];
    when(() => savings.addMoney(any(),
        sourceWalletId: any(named: 'sourceWalletId'),
        amountMinor: any(named: 'amountMinor'),
        pin: any(named: 'pin'),
        idempotencyKey: any(named: 'idempotencyKey'))).thenAnswer((call) async {
      expect(call.namedArguments[#sourceWalletId], 'w1');
      expect(call.namedArguments[#amountMinor], '2550');
      keys.add(call.namedArguments[#idempotencyKey] as String);
      if (keys.length == 1) throw Exception('connection lost');
    });
    await show(tester, const SavingsScreen());
    expect(find.text('40% of 450,000.00 SSP'), findsOneWidget);

    await tester.tap(find.text('Add money'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).at(0), '25.50');
    for (var attempt = 0; attempt < 2; attempt++) {
      await tester.enterText(find.byType(TextFormField).at(1), '1234');
      await tester.tap(find.text('Add money').last);
      await tester.pumpAndSettle();
    }
    expect(keys, hasLength(2));
    expect(keys.toSet(), hasLength(1));
    expect(find.byType(TextFormField), findsNothing); // the sheet closed once it worked
  });
}
