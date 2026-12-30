import 'package:dio/dio.dart';
import '../core/storage/secure_token_storage.dart';
import 'demo_store.dart';

/// Answers every request the app makes from [DemoStore], in the same shapes as
/// web/api, so the real screens run unchanged without a server.
class DemoBackend extends Interceptor {
  DemoBackend(this.store);
  final DemoStore store;

  static const ssPerUsd = 1295.0;
  final Map<String, Json> _pending = {};
  Json? _quote;

  @override
  Future<void> onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    await Future<void>.delayed(const Duration(milliseconds: 120));
    try {
      final body = options.data is Map ? Map<String, dynamic>.from(options.data as Map) : <String, dynamic>{};
      final data = _answer(options.method.toUpperCase(), options.path.split('/').where((p) => p.isNotEmpty).toList(), body, options.queryParameters);
      handler.resolve(Response(requestOptions: options, statusCode: 200, data: data));
    } on _Refused catch (e) {
      handler.reject(DioException(
        requestOptions: options,
        type: DioExceptionType.badResponse,
        response: Response(requestOptions: options, statusCode: e.status, data: {
          'error': {'code': 'DEMO', 'message': e.message},
        }),
      ));
    }
  }

  Json _byId(List<Json> list, String id) => list.firstWhere((e) => e['id'] == id, orElse: () => throw const _Refused(404, 'Not found'));

  int _spend(String walletId, Object? minor) {
    final amount = int.parse('$minor');
    if (_byId(store.wallets, walletId)['status'] != 'active') throw const _Refused(409, 'This wallet is frozen.');
    if (amount > (store.balances[walletId] ?? 0)) throw const _Refused(409, 'There is not enough money in this wallet.');
    return amount;
  }

  Json get _session => {'accessToken': 'demo', 'refreshToken': 'demo', 'profile': store.profile};

  Object? _answer(String method, List<String> p, Json body, Json query) {
    final get = method == 'GET';
    switch (p) {
      case ['auth', 'register'] || ['auth', 'forgot-password'] || ['auth', 'otp', 'request']:
        if (body['legalName'] != null) store.profile.addAll({'legalName': body['legalName'], 'phone': body['phone'], 'hasPin': false});
        return {'userId': store.profile['id'], 'phone': body['phone'], 'otpSent': true, 'devCode': '247247'};
      case ['auth', 'otp', 'verify'] || ['auth', 'reset-password']:
        if (body['code'] != '247247') throw const _Refused(400, 'That code is not right. Check the message and try again.');
        return _session;
      case ['auth', 'login']:
        if (body['phone'] == '+211912555010' || body['phone'] == 'demo') store.profile.addAll({'legalName': 'Nyandeng Deng', 'phone': '+211 912 555 010'});
        store.profile['hasPin'] = true;
        return _session;
      case ['auth', 'refresh']:
        return _session;
      case ['auth', 'pin', 'verify']:
        return {'verified': true};
      case ['me']:
        if (!get) store.profile.addAll(body);
        return store.profile;
      case ['me', 'devices']:
        return {
          'devices': [
            {'id': 'd1', 'name': 'This phone', 'platform': 'android', 'status': 'active', 'lastSeenAt': DateTime.now().toIso8601String()},
            {'id': 'd2', 'name': 'Chrome on a laptop', 'platform': 'web', 'status': 'active', 'lastSeenAt': '2026-12-27T17:20:00.000Z'},
          ],
        };
      case ['me', 'notifications']:
        return {'notifications': store.notifications};
      case ['me', 'notifications', final id, 'read']:
        return _byId(store.notifications, id)..['readAt'] = DateTime.now().toIso8601String();
      case ['kyc', 'status']:
        return {'status': store.profile['kycStatus'], 'reviewerNotes': null, 'history': <Json>[]};
      case ['kyc', 'documents']:
        final docs = [
          {'id': 'k1', 'docType': 'national_id', 'originalFilename': 'national-id.jpg'},
          {'id': 'k2', 'docType': 'selfie', 'originalFilename': 'selfie.jpg'},
        ];
        return get ? {'documents': docs} : docs.first;
      case ['kyc', 'submit']:
        return {'status': 'submitted'};

      case ['wallets']:
        if (get) return {'wallets': store.wallets};
        final id = store.newId();
        final wallet = {...store.wallets.first, 'id': id, 'currency': body['currency'], 'label': '${body['currency']} wallet', 'status': 'pending'};
        store.balances[id] = 0;
        store.wallets.add(wallet);
        return wallet;
      case ['wallets', final id]:
        return _byId(store.wallets, id);
      case ['wallets', final id, 'balance']:
        final minor = '${store.balances[id] ?? 0}';
        return {'availableMinor': minor, 'ledgerMinor': minor, 'heldMinor': '0', 'pendingMinor': '0'};
      case ['wallets', final id, 'transactions']:
        final wallet = _byId(store.wallets, id);
        return {
          'entries': [
            for (final e in store.payments.where((e) => e['currency'] == wallet['currency'] && (e['sourceWalletId'] ?? (e['currency'] == 'USD' ? 'w-usd' : 'w-ssp')) == id))
              {...e, 'transactionType': e['type'], 'description': e['title']},
          ],
        };
      case ['wallets', final id, 'activate'] || ['wallets', final id, 'unfreeze']:
        return _byId(store.wallets, id)
          ..['status'] = 'active'
          ..['frozenBy'] = null;
      case ['wallets', final id, 'freeze']:
        return _byId(store.wallets, id)
          ..['status'] = 'frozen'
          ..['frozenBy'] = 'customer';
      case ['wallets', final id, 'deposits']:
        return store.pay(type: 'deposit', title: 'Added from ${body['rail'] == 'bank_ssipss' ? 'a bank account' : 'mobile money'}', amountMinor: int.parse('${body['amountMinor']}'), walletId: id, inward: true);
      case ['wallets', final id, 'transfers']:
        return store.pay(type: 'wallet_transfer', title: 'Between your wallets', amountMinor: _spend(id, body['amountMinor']), walletId: id);

      case ['beneficiaries']:
        if (get) return {'beneficiaries': store.beneficiaries};
        final added = {...body, 'id': store.newId(), 'status': 'active'};
        store.beneficiaries.add(added);
        return added;
      case ['beneficiaries', 'banks']:
        return {
          'banks': [
            for (final (code, name) in const [('KCB', 'KCB Bank South Sudan'), ('EQUITY', 'Equity Bank South Sudan'), ('ECOBANK', 'Ecobank South Sudan'), ('IVORY', 'Ivory Bank'), ('KUSH', 'Kush Bank')])
              {'code': code, 'name': name},
          ],
        };
      case ['beneficiaries', final id]:
        store.beneficiaries.removeWhere((b) => b['id'] == id);
        return null;

      case ['payments', 'one-time-fee']:
        return {'amountMinor': '0'};
      case ['payments']:
        if (get) return {'payments': store.payments};
        final amount = _spend('${body['sourceWalletId']}', body['amountMinor']);
        final to = body['beneficiaryId'] == null ? null : _byId(store.beneficiaries, '${body['beneficiaryId']}');
        final id = store.newId();
        return _pending[id] = {
          ...body, 'id': id, 'status': 'validated', 'amountMinor': '$amount', 'feeMinor': '0', 'oneTimeFeeMinor': '0', //
          'providerChargeMinor': body['type'] == 'external_payout' ? '150000' : '0',
          'totalMinor': '${amount + (body['type'] == 'external_payout' ? 150000 : 0)}',
          'title': to?['label'] ?? (body['type'] == 'merchant_payment' ? 'Konyo Fresh Market' : 'Between your wallets'),
        };
      case ['payments', final id, 'confirm']:
        final pending = _pending.remove(id);
        if (pending == null) throw const _Refused(404, 'Not found');
        return store.pay(type: '${pending['type']}', title: '${pending['title']}', amountMinor: int.parse('${pending['totalMinor']}'), walletId: '${pending['sourceWalletId']}');
      case ['payments', final id] || ['payments', final id, 'receipt']:
        return _byId(store.payments, id);

      case ['pay', 'resolve']:
        return {
          'id': 'r1', 'reference': query['reference'] ?? 'KONYO-0182', 'merchantName': 'Konyo Fresh Market', 'currency': 'SSP', //
          'amountMinor': '820000', 'memo': 'Vegetables and rice', 'status': 'pending', 'payable': true,
        };

      case ['family', 'me']:
        return {'family': store.family, 'myMembership': store.members.first};
      case ['family', _, 'members']:
        return {'members': store.members};
      case ['family', _, 'invitations']:
        return {'id': store.newId(), 'devToken': 'DENG-2471'};
      case ['family', _, 'members', final id]:
        if (method == 'DELETE') {
          store.members.removeWhere((m) => m['userId'] == id);
          return null;
        }
        return store.members.firstWhere((m) => m['userId'] == id)..addAll(body);

      case ['fx', 'rates']:
        final toSsp = query['base'] == 'USD';
        return {'base': query['base'], 'quote': query['quote'], 'rate': '${query['base'] == query['quote'] ? 1 : toSsp ? ssPerUsd : 1 / ssPerUsd}'};
      case ['fx', 'quotes']:
        final toSsp = body['sourceCurrency'] == 'USD';
        final source = int.parse('${body['sourceAmountMinor']}');
        final rate = toSsp ? ssPerUsd * .985 : 1 / (ssPerUsd * 1.015);
        return _quote = {
          ...body, 'id': store.newId(), 'midRate': '$ssPerUsd', 'spreadBps': 150, 'effectiveRate': toSsp ? rate.toStringAsFixed(2) : rate.toStringAsFixed(6), //
          'feeMinor': '0', 'targetAmountMinor': '${(source * rate).round()}', 'status': 'active',
          'expiresAt': DateTime.now().add(const Duration(seconds: 60)).toIso8601String(),
        };
      case ['fx', 'quotes', _, 'lock']:
        return _quote!..['status'] = 'locked';
      case ['fx', 'quotes', _, 'convert']:
        final quote = _quote!;
        final source = _spend('${body['sourceWalletId']}', quote['sourceAmountMinor']);
        store.pay(type: 'fx_conversion', title: 'Exchanged to ${quote['targetCurrency']}', amountMinor: source, walletId: '${body['sourceWalletId']}');
        store.balances['${body['targetWalletId']}'] = (store.balances['${body['targetWalletId']}'] ?? 0) + int.parse('${quote['targetAmountMinor']}');
        return {'quote': quote..['status'] = 'consumed'};

      case ['cards']:
        if (get) return {'cards': store.cards};
        final name = {'personal': 'Personal Card', 'anaya': 'Anaya Card', 'family': 'Family Card', 'entrepreneurs': 'Entrepreneurs Card'}['${body['type']}']!;
        store.pay(type: 'card_order', title: name, amountMinor: _spend('w-ssp', body['priceMinor']));
        return store.newCard('${body['type']}', name, body['type'] == 'entrepreneurs' ? 'Deng General Trading' : null);
      case ['cards', 'products']:
        return {
          'identityVerified': true, 'sandbox': false, 'oneTimeFeeMinor': {'SSP': '0', 'USD': '0'}, 'priceMinor': {'SSP': '708333', 'USD': '547'}, //
          'products': [
            for (final (type, name, text, source) in const [
              ('personal', 'Personal Card', 'Everyday spending from your own wallet.', 'SSP wallet'),
              ('family', 'Family Card', 'Spending from the shared family wallet.', 'Deng household'),
              ('entrepreneurs', 'Entrepreneurs Card', 'Business spending from your shop’s balance.', 'Deng General Trading'),
              ('anaya', 'Anaya Card', 'Savings for a child and their future.', 'Anaya, school fees'),
            ])
              {
                'type': type, 'name': name, 'description': text, //
                'sources': [{'sourceId': 'src-$type', 'currency': 'SSP', 'label': source}],
              },
          ],
        };
      case ['cards', final id, 'payments']:
        return {
          'payments': [
            if (id != 'c3')
              for (final (memo, amount) in const [('Konyo Fresh Market', '820000'), ('Nile Pharmacy', '640000'), ('Juba Books', '1250000')])
                {'memo': memo, 'amountMinor': amount, 'currency': 'SSP', 'status': 'settled'},
          ],
        };
      case ['cards', final id, final action]:
        final card = _byId(store.cards, id);
        switch (action) {
          case 'activate' || 'unfreeze':
            card['status'] = 'active';
          case 'freeze':
            card['status'] = 'frozen';
            card['frozenBy'] = 'holder';
          case 'close':
            card['status'] = 'closed';
          case 'limits':
            card['dailyLimitMinor'] = body['dailyLimitMinor'];
            card['monthlyLimitMinor'] = body['monthlyLimitMinor'];
        }
        return card;

      case ['savings']:
        if (get) return {'savings': store.savings};
        final goal = {'id': store.newId(), 'status': 'active', 'targetMinor': null, ...body, 'savedMinor': '0', 'interestBps': 300, 'interestMinor': '0', 'cardId': null, 'automatic': null};
        store.savings.add(goal);
        return goal;
      case ['savings', final id, final action]:
        final goal = _byId(store.savings, id);
        final saved = int.parse('${goal['savedMinor']}');
        if (action == 'automatic') {
          goal['automatic'] = method == 'DELETE' ? null : {...body, 'nextRunOn': '2027-01-${'${body['dayOfMonth']}'.padLeft(2, '0')}', 'lastProblem': null};
        } else {
          final amount = int.parse('${body['amountMinor']}');
          final takeOut = action == 'withdrawals';
          if (takeOut && amount > saved) throw const _Refused(409, 'There is not that much in these savings.');
          final wallet = goal['currency'] == 'USD' ? 'w-usd' : 'w-ssp';
          if (!takeOut) _spend(wallet, amount);
          store.pay(type: takeOut ? 'savings_withdrawal' : 'savings_deposit', title: '${goal['childName']}, ${goal['goalName']}', amountMinor: amount, walletId: wallet, inward: takeOut);
          goal['savedMinor'] = '${takeOut ? saved - amount : saved + amount}';
        }
        return goal;
      default:
        return <String, dynamic>{};
    }
  }
}

class _Refused implements Exception {
  const _Refused(this.status, this.message);
  final int status;
  final String message;
}

/// Keeps the demo's sign-in in memory, so nothing is written to the device.
class DemoTokenStorage extends SecureTokenStorage {
  String? _token;
  @override
  Future<void> saveTokens({required String accessToken, required String refreshToken}) async => _token = accessToken;
  @override
  Future<String?> readAccessToken() async => _token;
  @override
  Future<String?> readRefreshToken() async => _token;
  @override
  Future<void> clear() async => _token = null;
  @override
  Future<String> readOrCreateDeviceFingerprint() async => 'demo';
}
