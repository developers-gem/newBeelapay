import 'package:flutter_test/flutter_test.dart';
import 'package:beelapay_mobile/core/utils/submission_guard.dart';

void main() {
  group('SubmissionGuard', () {
    test('idempotencyKey stays the same across retries of the same action', () {
      final guard = SubmissionGuard();
      final firstKey = guard.idempotencyKey;
      expect(guard.idempotencyKey, firstKey, reason: 'reading it again must not mint a new one');
    });

    test('reset() mints a new key only when explicitly called', () {
      final guard = SubmissionGuard();
      final firstKey = guard.idempotencyKey;
      guard.reset();
      expect(guard.idempotencyKey, isNot(firstKey));
    });

    test('runGuarded ignores a concurrent second call while one is in flight '
        '(brief: "protection against accidental duplicate payment submissions")', () async {
      final guard = SubmissionGuard();
      var executions = 0;

      Future<String> slowAction() async {
        executions++;
        await Future<void>.delayed(const Duration(milliseconds: 30));
        return 'done';
      }

      // Fire two calls back-to-back, as a real double-tap would.
      final first = guard.runGuarded(slowAction);
      final second = guard.runGuarded(slowAction);

      final results = await Future.wait([first, second]);
      expect(executions, 1, reason: 'the action itself must only run once');
      expect(results, ['done', null], reason: 'the second call is ignored outright, not queued');
    });

    test('a later call succeeds once the in-flight one has finished', () async {
      final guard = SubmissionGuard();
      final firstResult = await guard.runGuarded(() async => 'first');
      final secondResult = await guard.runGuarded(() async => 'second');
      expect(firstResult, 'first');
      expect(secondResult, 'second');
    });
  });

  group('SubmissionGuardNotifier', () {
    test('exposes loading state while an action runs and resets it after', () async {
      final notifier = SubmissionGuardNotifier();
      expect(notifier.loading, isFalse);

      final future = notifier.run(() async {
        expect(notifier.loading, isTrue);
        return 42;
      });

      final result = await future;
      expect(result, 42);
      expect(notifier.loading, isFalse);
    });

    test('resetForNewAttempt() changes the idempotency key', () {
      final notifier = SubmissionGuardNotifier();
      final firstKey = notifier.idempotencyKey;
      notifier.resetForNewAttempt();
      expect(notifier.idempotencyKey, isNot(firstKey));
    });
  });
}
