import 'package:dio/dio.dart';
import '../../../core/network/api_client.dart';

/// FX & currency engine client (Module M06). Mirrors
/// web/client/src/features/fx/fx.api.js.
class FxApi {
  FxApi(this._client);

  final ApiClient _client;

  Future<Map<String, dynamic>> fetchRate(String base, String quote) async {
    final response = await _client.dio.get('/fx/rates', queryParameters: {
      'base': base,
      'quote': quote,
    });
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> createQuote({
    required String sourceCurrency,
    required String targetCurrency,
    required String sourceAmountMinor,
  }) async {
    final response = await _client.dio.post('/fx/quotes', data: {
      'sourceCurrency': sourceCurrency,
      'targetCurrency': targetCurrency,
      'sourceAmountMinor': sourceAmountMinor,
    });
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> lockQuote(String quoteId) async {
    final response = await _client.dio.post('/fx/quotes/$quoteId/lock');
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> convertQuote(
    String quoteId, {
    required String sourceWalletId,
    required String targetWalletId,
    required String idempotencyKey,
  }) async {
    final response = await _client.dio.post(
      '/fx/quotes/$quoteId/convert',
      data: {'sourceWalletId': sourceWalletId, 'targetWalletId': targetWalletId},
      options: Options(headers: {'Idempotency-Key': idempotencyKey}),
    );
    return response.data as Map<String, dynamic>;
  }
}
