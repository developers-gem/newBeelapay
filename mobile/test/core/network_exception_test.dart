import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:beelapay_mobile/core/network/network_exception.dart';

RequestOptions _options() => RequestOptions(path: '/wallets/abc/transfers');

void main() {
  group('describeNetworkError', () {
    test('classifies a connection timeout as retryable "timeout"', () {
      final error = DioException(requestOptions: _options(), type: DioExceptionType.connectionTimeout);
      final failure = describeNetworkError(error);
      expect(failure.kind, NetworkFailureKind.timeout);
      expect(failure.isRetryable, isTrue);
    });

    test('classifies a connection error as retryable "offline" (brief: unstable network)', () {
      final error = DioException(requestOptions: _options(), type: DioExceptionType.connectionError);
      final failure = describeNetworkError(error);
      expect(failure.kind, NetworkFailureKind.offline);
      expect(failure.isRetryable, isTrue);
    });

    test('classifies a mistyped PIN as "validation", not an expired session, using the API error shape', () {
      final response = Response(
        requestOptions: _options(),
        statusCode: 401,
        data: {
          'error': {'code': 'INCORRECT_PIN', 'message': 'Incorrect PIN.'},
        },
      );
      final error = DioException(requestOptions: _options(), type: DioExceptionType.badResponse, response: response);
      expect(isIncorrectPin(error), isTrue);
      final failure = describeNetworkError(error);
      expect(failure.kind, NetworkFailureKind.validation);
      expect(failure.message, 'Incorrect PIN.');
    });

    test('classifies a 401 as "sessionExpired" (brief: session expiration)', () {
      final response = Response(requestOptions: _options(), statusCode: 401, data: {'message': 'Token expired'});
      final error = DioException(requestOptions: _options(), type: DioExceptionType.badResponse, response: response);
      final failure = describeNetworkError(error);
      expect(failure.kind, NetworkFailureKind.sessionExpired);
      expect(failure.isRetryable, isFalse);
    });

    test('classifies a 409 as "conflict" and surfaces the server message '
        '(e.g. insufficient funds, wrong PIN)', () {
      final response = Response(
        requestOptions: _options(),
        statusCode: 409,
        data: {'message': 'Insufficient available balance'},
      );
      final error = DioException(requestOptions: _options(), type: DioExceptionType.badResponse, response: response);
      final failure = describeNetworkError(error);
      expect(failure.kind, NetworkFailureKind.conflict);
      expect(failure.message, 'Insufficient available balance');
    });

    test('classifies a 503 as retryable "serverUnavailable" (brief: API unavailable)', () {
      final response = Response(requestOptions: _options(), statusCode: 503);
      final error = DioException(requestOptions: _options(), type: DioExceptionType.badResponse, response: response);
      final failure = describeNetworkError(error);
      expect(failure.kind, NetworkFailureKind.serverUnavailable);
      expect(failure.isRetryable, isTrue);
    });

    test('passes an already-converted NetworkFailure straight through', () {
      const original = NetworkFailure(NetworkFailureKind.validation, 'Check your input');
      expect(describeNetworkError(original), same(original));
    });

    test('falls back to "unknown" for a non-Dio, non-NetworkFailure error', () {
      final failure = describeNetworkError(StateError('boom'));
      expect(failure.kind, NetworkFailureKind.unknown);
    });
  });
}
