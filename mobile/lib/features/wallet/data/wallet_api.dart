import 'package:dio/dio.dart';
import '../../../core/network/api_client.dart';

/// Wallet & ledger client (Modules M04/M05). Mirrors
/// web/client/src/features/wallet/wallet.api.js — every amount travels as a
/// decimal-minor-units STRING end to end (never a double), matching the
/// Ledger Posting Service's no-floating-point-for-money rule.
class WalletApi {
  WalletApi(this._client);

  final ApiClient _client;

  Future<List<Map<String, dynamic>>> listWallets() async {
    final response = await _client.dio.get('/wallets');
    return List<Map<String, dynamic>>.from(response.data['wallets'] as List);
  }

  Future<Map<String, dynamic>> getWallet(String id) async {
    final response = await _client.dio.get('/wallets/$id');
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> getBalance(String id) async {
    final response = await _client.dio.get('/wallets/$id/balance');
    return response.data as Map<String, dynamic>;
  }

  Future<List<Map<String, dynamic>>> getHistory(String id) async {
    final response = await _client.dio.get('/wallets/$id/transactions');
    return List<Map<String, dynamic>>.from(response.data['entries'] as List);
  }

  Future<Map<String, dynamic>> createWallet({required String currency, String visibility = 'private'}) async {
    final response = await _client.dio.post('/wallets', data: {
      'currency': currency,
      'visibility': visibility,
    });
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> activateWallet(String id) async {
    final response = await _client.dio.post('/wallets/$id/activate');
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> freezeWallet(String id, {String? reason}) async {
    final response = await _client.dio.post('/wallets/$id/freeze', data: {
      if (reason != null) 'reason': reason,
    });
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> unfreezeWallet(String id) async {
    final response = await _client.dio.post('/wallets/$id/unfreeze');
    return response.data as Map<String, dynamic>;
  }

  /// [idempotencyKey] must be stable across retries of the *same* user
  /// action (one UUID generated when the form is submitted) so a retried
  /// request after a dropped connection never double-posts — see
  /// postingService.postJournal's idempotency contract.
  Future<Map<String, dynamic>> transfer({
    required String fromWalletId,
    required String toWalletId,
    required String amountMinor,
    required String pin,
    required String idempotencyKey,
    String? memo,
  }) async {
    final response = await _client.dio.post(
      '/wallets/$fromWalletId/transfers',
      data: {
        'destinationWalletId': toWalletId,
        'amountMinor': amountMinor,
        'pin': pin,
        if (memo != null && memo.isNotEmpty) 'memo': memo,
      },
      options: Options(headers: {'Idempotency-Key': idempotencyKey}),
    );
    return response.data as Map<String, dynamic>;
  }

  /// "Add/fund money" (brief item 11) — see
  /// web/api/src/modules/payments/deposit.service.js. [rail] is one of
  /// bank_ssipss / mobile_money_momo / mobile_money_mgurush.
  Future<Map<String, dynamic>> deposit({
    required String walletId,
    required String amountMinor,
    required String rail,
    required String idempotencyKey,
  }) async {
    final response = await _client.dio.post(
      '/wallets/$walletId/deposits',
      data: {'amountMinor': amountMinor, 'rail': rail},
      options: Options(headers: {'Idempotency-Key': idempotencyKey}),
    );
    return response.data as Map<String, dynamic>;
  }
}
