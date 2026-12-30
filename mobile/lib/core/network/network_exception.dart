import 'package:dio/dio.dart';

/// A user-facing classification of a failed request. Feature code should
/// catch [DioException] and convert it with [describeNetworkError] rather
/// than showing a raw exception message — brief: "Handle slow internet,
/// unstable network, request timeout, API unavailable, session expiration."
enum NetworkFailureKind {
  offline, // no connectivity at all, detected before the request even left the device
  timeout, // slow/unstable network — the request or response never arrived in time
  serverUnavailable, // 5xx / connection refused / DNS failure reaching the API
  sessionExpired, // 401 that survived a refresh attempt
  validation, // 400/422 — the server rejected the request shape/content
  conflict, // 409 — e.g. a business-rule conflict (insufficient funds, wrong PIN, stale state)
  forbidden, // 403
  notFound, // 404
  unknown,
}

class NetworkFailure implements Exception {
  const NetworkFailure(this.kind, this.message, {this.statusCode, this.serverMessage});

  final NetworkFailureKind kind;
  final String message;
  final int? statusCode;
  final String? serverMessage;

  bool get isRetryable =>
      kind == NetworkFailureKind.offline || kind == NetworkFailureKind.timeout || kind == NetworkFailureKind.serverUnavailable;

  @override
  String toString() => message;
}

/// Converts any error thrown by the shared [Dio] client into a
/// [NetworkFailure] with a message that is safe and useful to show
/// directly in the UI. Every screen's error states should funnel through
/// this so "slow internet" / "server unavailable" / "session expired" look
/// the same everywhere rather than each screen inventing its own wording.
NetworkFailure describeNetworkError(Object error) {
  if (error is NetworkFailure) return error;

  if (error is DioException) {
    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.transformTimeout:
        return const NetworkFailure(
          NetworkFailureKind.timeout,
          'The connection is too slow right now. Please check your internet and try again.',
        );
      case DioExceptionType.connectionError:
        return const NetworkFailure(
          NetworkFailureKind.offline,
          'No connection to BeelaPay right now. Check your internet connection and try again.',
        );
      case DioExceptionType.badCertificate:
        return const NetworkFailure(
          NetworkFailureKind.serverUnavailable,
          'Could not establish a secure connection. Please try again shortly.',
        );
      case DioExceptionType.cancel:
        return const NetworkFailure(NetworkFailureKind.unknown, 'The request was cancelled.');
      case DioExceptionType.badResponse:
        final status = error.response?.statusCode ?? 0;
        final serverMessage = _extractServerMessage(error.response?.data);
        if (status == 401 && isIncorrectPin(error)) {
          return NetworkFailure(
            NetworkFailureKind.validation,
            serverMessage ?? 'Incorrect PIN.',
            statusCode: status,
            serverMessage: serverMessage,
          );
        }
        if (status == 401) {
          return NetworkFailure(
            NetworkFailureKind.sessionExpired,
            'Your session has expired. Please log in again.',
            statusCode: status,
            serverMessage: serverMessage,
          );
        }
        if (status == 403) {
          return NetworkFailure(
            NetworkFailureKind.forbidden,
            serverMessage ?? 'You do not have permission to do that.',
            statusCode: status,
            serverMessage: serverMessage,
          );
        }
        if (status == 404) {
          return NetworkFailure(
            NetworkFailureKind.notFound,
            serverMessage ?? 'We could not find what you were looking for.',
            statusCode: status,
            serverMessage: serverMessage,
          );
        }
        if (status == 409) {
          return NetworkFailure(
            NetworkFailureKind.conflict,
            serverMessage ?? 'That could not be completed because something has changed. Please refresh and try again.',
            statusCode: status,
            serverMessage: serverMessage,
          );
        }
        if (status == 400 || status == 422) {
          return NetworkFailure(
            NetworkFailureKind.validation,
            serverMessage ?? 'Please check the details you entered and try again.',
            statusCode: status,
            serverMessage: serverMessage,
          );
        }
        if (status >= 500) {
          return NetworkFailure(
            NetworkFailureKind.serverUnavailable,
            'BeelaPay is temporarily unavailable. Please try again in a moment.',
            statusCode: status,
            serverMessage: serverMessage,
          );
        }
        return NetworkFailure(
          NetworkFailureKind.unknown,
          serverMessage ?? 'Something went wrong. Please try again.',
          statusCode: status,
          serverMessage: serverMessage,
        );
      case DioExceptionType.unknown:
        return const NetworkFailure(
          NetworkFailureKind.offline,
          'No connection to BeelaPay right now. Check your internet connection and try again.',
        );
    }
  }

  return NetworkFailure(NetworkFailureKind.unknown, error.toString());
}

/// A mistyped PIN is also a 401, but the session itself is still valid.
bool isIncorrectPin(DioException error) {
  final data = error.response?.data;
  return data is Map && data['error'] is Map && data['error']['code'] == 'INCORRECT_PIN';
}

String? _extractServerMessage(dynamic data) {
  // The API's standard shape: { error: { code, message, ... } }.
  if (data is Map && data['error'] is Map && data['error']['message'] is String) {
    return data['error']['message'] as String;
  }
  if (data is Map && data['message'] is String) return data['message'] as String;
  if (data is Map && data['error'] is String) return data['error'] as String;
  return null;
}
