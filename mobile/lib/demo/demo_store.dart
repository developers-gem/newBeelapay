import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

typedef Json = Map<String, dynamic>;

/// The made-up customer, shop and agent behind the demo. Everything here is
/// invented, and it starts again each time the app is opened.
class DemoStore extends ChangeNotifier {
  DemoStore() {
    final now = DateTime.now();
    DateTime ago({int days = 0, int hours = 0}) => now.subtract(Duration(days: days, hours: hours));
    for (final (type, title, amount, currency, at, inward) in [
      ('merchant_payment', 'Konyo Fresh Market', 820000, 'SSP', ago(hours: 2), false),
      ('p2p_transfer', 'Majok Garang', 4000000, 'SSP', ago(hours: 5), true),
      ('bill_payment', 'Electricity, meter 0143 2218', 2000000, 'SSP', ago(days: 1), false),
      ('p2p_transfer', 'Achol Deng', 1500000, 'SSP', ago(days: 1, hours: 4), false),
      ('airtime', 'Airtime, +211 912 555 010', 300000, 'SSP', ago(days: 2), false),
      ('deposit', 'From Akuol Deng, London', 15000, 'USD', ago(days: 3), true),
      ('savings_deposit', 'Anaya, school fees', 1000000, 'SSP', ago(days: 4), false),
      ('school_fees', 'Juba Hills Primary School', 4500000, 'SSP', ago(days: 6), false),
      ('merchant_payment', 'Nile Pharmacy', 640000, 'SSP', ago(days: 7), false),
      ('salary', 'Salary, White Nile Logistics', 42000000, 'SSP', ago(days: 9), true),
      ('external_payout', 'Equity account, Deng Ayuel', 6000000, 'SSP', ago(days: 11), false),
      ('fx_conversion', 'Exchanged USD to SSP', 5000, 'USD', ago(days: 12), false),
    ]) {
      _add(type: type, title: title, amountMinor: amount, currency: currency, at: at, inward: inward);
    }
    payments = payments.reversed.toList();
  }

  int _next = 100;
  String newId() => 'demo-${_next++}';

  final Json profile = {
    'id': 'u-nyandeng', 'legalName': 'Nyandeng Deng', 'phone': '+211 912 555 010', 'email': 'nyandeng@example.com', //
    'status': 'active', 'kycStatus': 'approved', 'kycTier': 'tier2', 'hasPin': true, 'phoneVerified': true,
    'preferredLanguage': 'en', 'roles': ['customer'],
  };

  final List<Json> wallets = [
    _wallet('w-ssp', 'SSP', 'Everyday pounds'),
    _wallet('w-usd', 'USD', 'Dollars'),
    {..._wallet('w-fam', 'SSP', 'Deng household'), 'visibility': 'shared', 'ownerType': 'family', 'familyId': 'fam-1'},
  ];
  final Map<String, int> balances = {'w-ssp': 24850000, 'w-usd': 32000, 'w-fam': 18600000};

  static Json _wallet(String id, String currency, String label) => {
        'id': id, 'ownerType': 'user', 'ownerUserId': 'u-nyandeng', 'visibility': 'private', 'currency': currency, //
        'status': 'active', 'label': label, 'frozenBy': null, 'createdAt': '2026-10-04T08:00:00.000Z',
      };

  List<Json> payments = [];

  Json _add({required String type, required String title, required int amountMinor, required String currency, DateTime? at, bool inward = false, String status = 'settled'}) {
    final id = newId();
    final when = (at ?? DateTime.now()).toIso8601String();
    final payment = <String, dynamic>{
      'id': id, 'type': type, 'title': title, 'direction': inward ? 'credit' : 'debit', 'rail': 'internal', 'status': status, //
      'currency': currency, 'amountMinor': '$amountMinor', 'feeMinor': '0', 'providerChargeMinor': '0', 'oneTimeFeeMinor': '0',
      'totalMinor': '$amountMinor', 'memo': title, 'receiptNumber': 'BP-${240000 + _next}',
      'history': [
        {'status': 'initiated', 'changedAt': when},
        {'status': status, 'changedAt': when},
      ],
      'createdAt': when, 'updatedAt': when,
    };
    payments.insert(0, payment);
    return payment;
  }

  /// Records a payment and moves the balance with it.
  Json pay({required String type, required String title, required int amountMinor, String walletId = 'w-ssp', bool inward = false}) {
    final wallet = wallets.firstWhere((w) => w['id'] == walletId);
    balances[walletId] = balances[walletId]! + (inward ? amountMinor : -amountMinor);
    final payment = _add(type: type, title: title, amountMinor: amountMinor, currency: wallet['currency'] as String, inward: inward);
    payment['sourceWalletId'] = walletId;
    notifications.insert(0, {
      'id': newId(), 'type': type, 'title': inward ? 'Money received' : 'Payment sent', 'body': title, //
      'readAt': null, 'createdAt': payment['createdAt'],
    });
    notifyListeners();
    return payment;
  }

  final List<Json> notifications = [
    {'id': 'n1', 'title': 'Majok Garang sent you 40,000 SSP', 'body': 'It is in your everyday wallet now.', 'readAt': null, 'createdAt': _ago(5)},
    {'id': 'n2', 'title': 'School fees are due on Friday', 'body': 'Juba Hills Primary School, term 1: 45,000 SSP.', 'readAt': null, 'createdAt': _ago(20)},
    {'id': 'n3', 'title': 'Garang reached 80% of the weekly limit', 'body': '8,000 of 10,000 SSP from the family wallet.', 'readAt': null, 'createdAt': _ago(28)},
    {'id': 'n4', 'title': 'Anaya earned interest', 'body': '842.50 SSP was added to the school fees savings.', 'readAt': _ago(40), 'createdAt': _ago(50)},
    {'id': 'n5', 'title': 'New phone signed in', 'body': 'If this was not you, open Security and remove it.', 'readAt': _ago(80), 'createdAt': _ago(90)},
  ];
  static String _ago(int hours) => DateTime.now().subtract(Duration(hours: hours)).toIso8601String();

  final List<Json> beneficiaries = [
    {'id': 'b1', 'type': 'internal', 'label': 'Achol Deng', 'phone': '+211 921 555 044', 'currency': 'SSP', 'status': 'active'},
    {'id': 'b2', 'type': 'internal', 'label': 'Majok Garang', 'phone': '+211 912 555 078', 'currency': 'SSP', 'status': 'active'},
    {'id': 'b3', 'type': 'internal', 'label': 'Mama Rebecca', 'phone': '+211 927 555 102', 'currency': 'SSP', 'status': 'active'},
    {'id': 'b4', 'type': 'internal', 'label': 'Garang Lual', 'phone': '+211 915 555 060', 'currency': 'SSP', 'status': 'active'},
    {'id': 'b5', 'type': 'bank_ssipss', 'label': 'Deng Ayuel', 'accountRef': '0044 1829 33', 'bankCode': 'EQUITY', 'bankName': 'Equity Bank South Sudan', 'currency': 'SSP', 'status': 'active'},
    {'id': 'b6', 'type': 'mobile_money_momo', 'label': 'Aunt Nyibol', 'accountRef': '+211 921 555 090', 'currency': 'SSP', 'status': 'active'},
  ];

  final Json family = {'id': 'fam-1', 'name': 'Deng household', 'status': 'active', 'masterUserId': 'u-nyandeng', 'maxAttachedAccounts': 5, 'sharedWalletId': 'w-fam'};
  final List<Json> members = [
    _member('u-nyandeng', 'Nyandeng Deng', 'master', 0, 0, 'You'),
    _member('u-achol', 'Achol Deng', 'attached', 1500000, 9000000, 'Sister'),
    _member('u-garang', 'Garang Deng', 'attached', 200000, 1000000, 'Son, 16'),
    _member('u-rebecca', 'Mama Rebecca', 'attached', 500000, 4000000, 'Mother'),
  ];
  static Json _member(String id, String name, String role, int daily, int monthly, String relation) => {
        'userId': id, 'name': name, 'relation': relation, 'role': role, 'status': 'active', //
        'sharedWalletPermissions': ['view', if (id != 'u-garang') 'initiate_transaction', if (role == 'master') 'approve_transaction'],
        'dailyLimitMinor': {'SSP': '$daily'}, 'monthlyLimitMinor': {'SSP': '$monthly'},
        'spentMinor': {'u-achol': 3850000, 'u-garang': 800000, 'u-rebecca': 1200000}[id] ?? 0,
      };

  final List<Json> cards = [
    _card('c1', 'personal', 'Personal Card', 'Nyandeng Deng', '4821', 'active', 5000000, 25000000),
    _card('c2', 'family', 'Family Card', 'Achol Deng', '7702', 'active', 1500000, 9000000),
    _card('c3', 'anaya', 'Anaya Card', 'Anaya', '0377', 'issued', 0, 0),
  ];
  static Json _card(String id, String type, String name, String holder, String last4, String status, int daily, int monthly, [String? business]) => {
        'id': id, 'type': type, 'productName': name, 'isHolder': true, 'currency': 'SSP', 'nameOnCard': holder, 'businessName': business, //
        'last4': last4, 'status': status, 'frozenBy': null, 'dailyLimitMinor': '$daily', 'monthlyLimitMinor': '$monthly',
      };
  Json newCard(String type, String name, String? business) {
    final card = _card(newId(), type, name, type == 'anaya' ? 'Anaya' : 'Nyandeng Deng', '${1000 + _next * 7 % 9000}', 'issued', 0, 0, business);
    cards.add(card);
    return card;
  }

  final List<Json> savings = [
    {
      'id': 's1', 'childName': 'Anaya', 'goalName': 'School fees', 'currency': 'SSP', 'status': 'active', 'savedMinor': '18000000', 'targetMinor': '45000000', //
      'cardId': 'c3', 'interestBps': 300, 'interestMinor': '84250',
      'automatic': {'amountMinor': '1000000', 'dayOfMonth': 5, 'sourceWalletId': 'w-ssp', 'nextRunOn': '2027-01-05', 'lastRunOn': '2026-12-05', 'lastProblem': null},
    },
    {
      'id': 's2', 'childName': 'Garang', 'goalName': 'First laptop', 'currency': 'USD', 'status': 'active', 'savedMinor': '14000', 'targetMinor': '35000', //
      'cardId': null, 'interestBps': 300, 'interestMinor': '61', 'automatic': null,
    },
  ];

  /// What a new screen asked for (a loan, a policy, a claim), newest first.
  final List<String> done = [];
  void note(String what) {
    done.insert(0, what);
    notifyListeners();
  }
}

final demoStoreProvider = ChangeNotifierProvider<DemoStore>((ref) => DemoStore());
