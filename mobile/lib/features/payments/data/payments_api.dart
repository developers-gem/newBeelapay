import 'package:dio/dio.dart';
import '../../../core/network/api_client.dart';

/// Payment Orchestration client (Module M07). Mirrors
/// web/client/src/features/payments/payments.api.js — every amount travels as
/// a decimal-minor-units STRING end to end, matching the Ledger Posting
/// Service's no-floating-point-for-money rule.
class PaymentsApi {
  PaymentsApi(this._client);

  final ApiClient _client;

  // --- Beneficiaries -------------------------------------------------------

  Future<List<Map<String, dynamic>>> listBeneficiaries() async {
    final response = await _client.dio.get('/beneficiaries');
    return List<Map<String, dynamic>>.from(response.data['beneficiaries'] as List);
  }

  Future<Map<String, dynamic>> createBeneficiary({
    required String type,
    required String label,
    String? phone,
    String? accountRef,
    String? bankCode,
    required String currency,
  }) async {
    final response = await _client.dio.post('/beneficiaries', data: {
      'type': type,
      'label': label,
      if (phone != null) 'phone': phone,
      if (accountRef != null) 'accountRef': accountRef,
      if (bankCode != null) 'bankCode': bankCode,
      'currency': currency,
    });
    return response.data as Map<String, dynamic>;
  }

  /// The banks money can be sent to: `code` and `name`.
  Future<List<Map<String, dynamic>>> listBanks() async {
    final response = await _client.dio.get('/beneficiaries/banks');
    return List<Map<String, dynamic>>.from(response.data['banks'] as List);
  }

  Future<void> removeBeneficiary(String beneficiaryId) async {
    await _client.dio.delete('/beneficiaries/$beneficiaryId');
  }

  // --- Payments --------------------------------------------------------------

  Future<List<Map<String, dynamic>>> listPayments() async {
    final response = await _client.dio.get('/payments');
    return List<Map<String, dynamic>>.from(response.data['payments'] as List);
  }

  Future<Map<String, dynamic>> getPayment(String paymentId) async {
    final response = await _client.dio.get('/payments/$paymentId');
    return response.data as Map<String, dynamic>;
  }

  /// [idempotencyKey] must be stable across retries of the *same* user
  /// action (one UUID generated when the form is submitted), matching
  /// `walletApi.transfer`'s contract.
  ///
  /// [merchantPaymentRequestId] (Module M08) is the dynamic-QR / typed-code
  /// path: when set, `amountMinor`/`currency` are optional — the server
  /// resolves them from the payment request itself (required only for an
  /// "open" request with no fixed amount, same contract as the USSD and web
  /// merchant-payment flows).
  Future<Map<String, dynamic>> initiatePayment({
    required String type,
    required String sourceWalletId,
    String? destinationWalletId,
    String? beneficiaryId,
    String? merchantPaymentRequestId,
    String? amountMinor,
    String? currency,
    String? memo,
    required String idempotencyKey,
  }) async {
    final response = await _client.dio.post(
      '/payments',
      data: {
        'type': type,
        'sourceWalletId': sourceWalletId,
        if (destinationWalletId != null) 'destinationWalletId': destinationWalletId,
        if (beneficiaryId != null) 'beneficiaryId': beneficiaryId,
        if (merchantPaymentRequestId != null) 'merchantPaymentRequestId': merchantPaymentRequestId,
        if (amountMinor != null) 'amountMinor': amountMinor,
        if (currency != null) 'currency': currency,
        if (memo != null && memo.isNotEmpty) 'memo': memo,
      },
      options: Options(headers: {'Idempotency-Key': idempotencyKey}),
    );
    return response.data as Map<String, dynamic>;
  }

  /// What the customer's next payment will add in minor units: '0' once the one-time fee has been paid.
  Future<String> getOneTimeFeeMinor(String currency) async {
    final response = await _client.dio.get('/payments/one-time-fee', queryParameters: {'currency': currency});
    return (response.data as Map<String, dynamic>)['amountMinor'] as String;
  }

  Future<Map<String, dynamic>> confirmPayment(String paymentId, String pin) async {
    final response = await _client.dio.post('/payments/$paymentId/confirm', data: {'pin': pin});
    return response.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> getReceipt(String paymentId) async {
    final response = await _client.dio.get('/payments/$paymentId/receipt');
    return response.data as Map<String, dynamic>;
  }

  // --- Notifications (functionality item 15) --------------------------------

  Future<List<Map<String, dynamic>>> listNotifications() async {
    final response = await _client.dio.get('/me/notifications');
    return List<Map<String, dynamic>>.from(response.data['notifications'] as List);
  }

  Future<Map<String, dynamic>> markNotificationRead(String notificationId) async {
    final response = await _client.dio.post('/me/notifications/$notificationId/read');
    return response.data as Map<String, dynamic>;
  }
}
