import '../../../core/network/api_client.dart';

/// BeelaPay Cards client. Mirrors web/client/src/features/cards/cards.api.js.
/// The API only ever returns a card's last four digits.
class CardsApi {
  CardsApi(this._client);

  final ApiClient _client;

  Future<List<Map<String, dynamic>>> listCards() async => _list('/cards', 'cards');

  /// The four cards, and which of the customer's wallets each could spend from.
  Future<Map<String, dynamic>> getProducts() async => (await _client.dio.get('/cards/products')).data as Map<String, dynamic>;

  Future<List<Map<String, dynamic>>> listPayments(String cardId) => _list('/cards/$cardId/payments', 'payments');

  /// [priceMinor] is the price the customer was shown. The order is refused if it has changed.
  Future<void> order({
    required String type,
    required String sourceId,
    required String currency,
    required String priceMinor,
    required String pin,
  }) =>
      _client.dio.post('/cards', data: {'type': type, 'sourceId': sourceId, 'currency': currency, 'priceMinor': priceMinor, 'pin': pin});

  Future<void> activate(String cardId, String pin) => _client.dio.post('/cards/$cardId/activate', data: {'pin': pin});

  Future<void> freeze(String cardId) => _client.dio.post('/cards/$cardId/freeze');

  Future<void> unfreeze(String cardId) => _client.dio.post('/cards/$cardId/unfreeze');

  /// [reason] is lost, stolen or not_needed.
  Future<void> close(String cardId, String reason) => _client.dio.post('/cards/$cardId/close', data: {'reason': reason});

  Future<void> setLimits(String cardId, {required String dailyLimitMinor, required String monthlyLimitMinor, required String pin}) =>
      _client.dio.patch(
        '/cards/$cardId/limits',
        data: {'dailyLimitMinor': dailyLimitMinor, 'monthlyLimitMinor': monthlyLimitMinor, 'pin': pin},
      );

  Future<List<Map<String, dynamic>>> _list(String path, String key) async =>
      List<Map<String, dynamic>>.from((await _client.dio.get(path)).data[key] as List);
}
