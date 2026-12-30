import 'package:dio/dio.dart';
import '../../../core/network/api_client.dart';

/// Savings an adult keeps for a child. Mirrors
/// web/client/src/features/savings/savings.api.js.
class SavingsApi {
  SavingsApi(this._client);

  final ApiClient _client;

  Future<List<Map<String, dynamic>>> list() async =>
      List<Map<String, dynamic>>.from((await _client.dio.get('/savings')).data['savings'] as List);

  Future<void> create({required String childName, required String goalName, required String currency, String? targetMinor}) =>
      _client.dio.post('/savings', data: {
        'childName': childName,
        'goalName': goalName,
        'currency': currency,
        if (targetMinor != null) 'targetMinor': targetMinor,
      });

  /// [idempotencyKey] must stay the same when the same request is retried.
  Future<void> addMoney(
    String id, {
    required String sourceWalletId,
    required String amountMinor,
    required String pin,
    required String idempotencyKey,
  }) =>
      _client.dio.post(
        '/savings/$id/deposits',
        data: {'sourceWalletId': sourceWalletId, 'amountMinor': amountMinor, 'pin': pin},
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );

  /// Moves the same amount on [dayOfMonth] every month, or changes that.
  Future<void> setAutomatic(String id, {required String sourceWalletId, required String amountMinor, required int dayOfMonth, required String pin}) =>
      _client.dio.put(
        '/savings/$id/automatic',
        data: {'sourceWalletId': sourceWalletId, 'amountMinor': amountMinor, 'dayOfMonth': dayOfMonth, 'pin': pin},
      );

  Future<void> stopAutomatic(String id) => _client.dio.delete('/savings/$id/automatic');

  Future<void> takeOut(String id, {required String amountMinor, required String pin, required String idempotencyKey}) => _client.dio.post(
        '/savings/$id/withdrawals',
        data: {'amountMinor': amountMinor, 'pin': pin},
        options: Options(headers: {'Idempotency-Key': idempotencyKey}),
      );
}
