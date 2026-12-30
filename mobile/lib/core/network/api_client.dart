import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';
import '../storage/secure_token_storage.dart';
import 'network_exception.dart';

/// Shared Dio client used by every feature module. Mirrors
/// web/client/src/api/client.js: attaches a correlation id to every request
/// and transparently refreshes the access token on a 401, matching the
/// server's refresh-rotation contract (web/api/src/modules/auth).
///
/// Also handles the brief's network-resilience requirements directly at
/// this one layer so every feature gets them for free:
///  - explicit connect/send/receive timeouts (never hang forever on a slow
///    or dead connection — surfaces as a clear `NetworkFailureKind.timeout`
///    via network_exception.dart rather than an indefinite spinner);
///  - a bounded automatic retry for *idempotent, connection-level* failures
///    only (timeouts/connection errors on GET, or any request carrying an
///    `Idempotency-Key` header) — a money-moving POST without an
///    idempotency key is never auto-retried here, because retrying it
///    blindly is exactly the "duplicate payment submission" the brief says
///    to protect against. Requests that DO carry an Idempotency-Key are
///    safe to retry because the server de-dupes on that key.
class ApiClient {
  /// [answerWith] replaces the network, for the demo.
  ApiClient({required String baseUrl, SecureTokenStorage? tokenStorage, this.onSessionExpired, Interceptor? answerWith})
      : _tokenStorage = tokenStorage ?? SecureTokenStorage(),
        dio = Dio(
          BaseOptions(
            baseUrl: baseUrl,
            connectTimeout: const Duration(seconds: 15),
            sendTimeout: const Duration(seconds: 20),
            receiveTimeout: const Duration(seconds: 20),
          ),
        ) {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          options.headers['x-correlation-id'] = const Uuid().v4();
          final accessToken = await _tokenStorage.readAccessToken();
          if (accessToken != null) {
            options.headers['Authorization'] = 'Bearer $accessToken';
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          if (answerWith != null) return handler.next(error);
          // Refreshing and replaying a mistyped PIN would burn a second attempt
          // and then sign the person out.
          if (error.response?.statusCode == 401 && !isIncorrectPin(error) && !_isRetry(error.requestOptions)) {
            try {
              final newAccessToken = await _refreshAccessToken();
              final retryOptions = error.requestOptions..headers['Authorization'] = 'Bearer $newAccessToken';
              retryOptions.extra['retried'] = true;
              final response = await dio.fetch(retryOptions);
              return handler.resolve(response);
            } on DioException {
              await _tokenStorage.clear();
              onSessionExpired?.call();
            }
          }

          if (_isSafeToRetryOnce(error)) {
            try {
              final retryOptions = error.requestOptions;
              retryOptions.extra['networkRetried'] = true;
              await Future.delayed(const Duration(milliseconds: 600));
              final response = await dio.fetch(retryOptions);
              return handler.resolve(response);
            } on DioException {
              // fall through to the original error below
            }
          }

          handler.next(error);
        },
      ),
    );
    if (answerWith != null) dio.interceptors.add(answerWith);
  }

  final Dio dio;
  final SecureTokenStorage _tokenStorage;

  /// Invoked once a 401 survives a refresh attempt (the session is
  /// genuinely over, not just a stale access token) — wired in
  /// auth_providers.dart to flip [AuthController]'s state to
  /// `unauthenticated` so the router redirect takes the person back to the
  /// login screen with a "session expired" message, rather than leaving
  /// them stuck on a screen that will now 401 on every request.
  final void Function()? onSessionExpired;

  bool _isRetry(RequestOptions options) => options.extra['retried'] == true;

  bool _isSafeToRetryOnce(DioException error) {
    final options = error.requestOptions;
    if (options.extra['networkRetried'] == true) return false;
    final isTransient = error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.connectionError ||
        error.type == DioExceptionType.receiveTimeout;
    if (!isTransient) return false;
    final hasIdempotencyKey = options.headers.containsKey('Idempotency-Key');
    final isReadOnly = options.method.toUpperCase() == 'GET';
    return isReadOnly || hasIdempotencyKey;
  }

  Future<String> _refreshAccessToken() async {
    final refreshToken = await _tokenStorage.readRefreshToken();
    if (refreshToken == null) {
      throw DioException(requestOptions: RequestOptions(path: '/auth/refresh'));
    }
    final response = await dio.post('/auth/refresh', data: {'refreshToken': refreshToken});
    final newAccessToken = response.data['accessToken'] as String;
    final newRefreshToken = response.data['refreshToken'] as String;
    await _tokenStorage.saveTokens(accessToken: newAccessToken, refreshToken: newRefreshToken);
    return newAccessToken;
  }
}

/// Default base URL per platform's loopback convention for local dev
/// (Android emulator cannot reach "localhost" directly — it maps to the
/// emulator itself, so 10.0.2.2 is used instead). Overridable at build time
/// with `--dart-define=API_BASE_URL=https://api.beelapay.example/api/v1`
/// for staging/production builds.
String defaultApiBaseUrl() {
  const override = String.fromEnvironment('API_BASE_URL');
  if (override.isNotEmpty) return override;
  if (defaultTargetPlatform == TargetPlatform.android) return 'http://10.0.2.2:4000/api/v1';
  return 'http://localhost:4000/api/v1';
}
