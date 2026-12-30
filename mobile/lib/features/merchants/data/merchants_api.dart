import '../../../core/network/api_client.dart';

/// Customer-facing merchant/QR client (Module M08). Mirrors the
/// `/pay/resolve` lookup web/client's merchant portal uses for its own
/// "pay by code" fallback — here it's the result of a camera QR scan
/// instead of a typed reference. The actual money movement still goes
/// through `PaymentsApi.initiatePayment`/`confirmPayment` with
/// `type: 'merchant_payment'`, exactly like every other payment rail — a
/// merchant QR is never a separate money-moving path.
class MerchantsApi {
  MerchantsApi(this._client);

  final ApiClient _client;

  /// Resolves a scanned QR payload or a typed merchant-code reference to a
  /// payable (or already-paid/expired/cancelled) payment request, before
  /// the customer is asked to confirm with their PIN.
  Future<Map<String, dynamic>> resolvePaymentRequest({String? requestId, String? reference}) async {
    final response = await _client.dio.get(
      '/pay/resolve',
      queryParameters: {
        if (requestId != null) 'requestId': requestId,
        if (reference != null) 'reference': reference,
      },
    );
    return response.data as Map<String, dynamic>;
  }
}
