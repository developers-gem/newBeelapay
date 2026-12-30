import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

/// Protects a money-moving action against accidental duplicate submission
/// (brief: "Protection against accidental duplicate payment submissions"),
/// on top of (not instead of) the server-side Idempotency-Key contract
/// every money-moving endpoint already requires.
///
/// Two layers:
///  1. [idempotencyKey] is generated once, when the form is first opened
///     for submission, and reused for every retry of that *same* logical
///     action — a double-tap, a retried request after a dropped
///     connection, or an explicit "try again" all carry the identical key,
///     so the server recognizes the retry and never re-executes the money
///     movement. A fresh key is only ever minted by calling [reset] after
///     a definitively new action (e.g. the user goes back and edits the
///     amount, or the previous attempt terminally failed and they are
///     starting over).
///  2. [runGuarded] is a client-side latch: while a submission is already
///     in flight, a second call is ignored outright rather than firing a
///     second request at all — closing the gap between a user's double-tap
///     and the network request actually being dispatched (a double-tap can
///     register before the button's `disabled` state has even repainted).
class SubmissionGuard {
  SubmissionGuard() : idempotencyKey = const Uuid().v4();

  String idempotencyKey;
  bool _inFlight = false;

  bool get isInFlight => _inFlight;

  /// Runs [action] only if no other call is currently in flight. Returns
  /// the action's result, or `null` if this call was ignored because one
  /// was already running.
  Future<T?> runGuarded<T>(Future<T> Function() action) async {
    if (_inFlight) return null;
    _inFlight = true;
    try {
      return await action();
    } finally {
      _inFlight = false;
    }
  }

  /// Call after a submission has terminally succeeded or the user starts a
  /// genuinely new attempt (not a retry of the failed one) — e.g. they
  /// change the amount/recipient and try again.
  void reset() {
    idempotencyKey = const Uuid().v4();
  }
}

/// A [ChangeNotifier] wrapper so widgets can rebuild their submit button's
/// enabled/loading state off a [SubmissionGuard] without manual setState
/// plumbing in every screen.
class SubmissionGuardNotifier extends ChangeNotifier {
  final SubmissionGuard guard = SubmissionGuard();
  bool _loading = false;
  bool get loading => _loading;
  String get idempotencyKey => guard.idempotencyKey;

  Future<T?> run<T>(Future<T> Function() action) async {
    if (_loading) return null;
    _loading = true;
    notifyListeners();
    try {
      return await guard.runGuarded(action);
    } finally {
      _loading = false;
      notifyListeners();
    }
  }

  void resetForNewAttempt() {
    guard.reset();
    notifyListeners();
  }
}
