import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../storage/app_preferences.dart';
import 'biometric_service.dart';
import '../../features/auth/application/auth_providers.dart';

/// Automatic session/app-lock expiry (brief: "Automatic session expiry" +
/// "Transaction PIN"). This is deliberately separate from the server-side
/// access/refresh token lifecycle (which keeps the API session alive) —
/// this is a local, UI-level re-authentication gate: once the app has been
/// backgrounded for longer than [lockAfter], the next time it is opened the
/// person must re-enter their transaction PIN (or unlock with biometrics,
/// if enabled) before any wallet/payment content is shown again, even
/// though their underlying API session is still valid. Reuses the same
/// transaction PIN already created in PIN Setup / verified on payment
/// confirmation (`AuthApi.verifyPin`) rather than inventing a second PIN —
/// the backend exposes exactly one PIN concept (`/auth/pin[/verify]`), so
/// this app intentionally gives it two consistent purposes: confirming a
/// payment, and unlocking the app.
enum AppLockState { unknown, locked, unlocked }

const lockAfter = Duration(minutes: 2);

class AppLockController extends StateNotifier<AppLockState> {
  AppLockController(this._ref) : super(AppLockState.unknown);

  final Ref _ref;

  /// Called once, right after a successful login/registration/app start
  /// with a valid session — starts the app unlocked.
  void unlockForFreshSession() {
    state = AppLockState.unlocked;
    _ref.read(appPreferencesProvider).touchLastActive();
  }

  /// Called whenever the app resumes from the background.
  Future<void> onAppResumed() async {
    final prefs = _ref.read(appPreferencesProvider);
    final lastActive = prefs.lastActiveAt;
    if (lastActive == null) return; // never unlocked this session yet (e.g. cold start) — splash/router decides
    if (DateTime.now().difference(lastActive) > lockAfter) {
      state = AppLockState.locked;
    }
  }

  /// Called whenever the app is backgrounded, to record the point in time
  /// the inactivity window should be measured from.
  void onAppPaused() {
    _ref.read(appPreferencesProvider).touchLastActive();
  }

  Future<bool> tryBiometricUnlock() async {
    final prefs = _ref.read(appPreferencesProvider);
    if (!prefs.biometricEnabled) return false;
    final biometrics = _ref.read(biometricServiceProvider);
    if (!await biometrics.isSupported()) return false;
    final ok = await biometrics.authenticate(reason: 'Unlock BeelaPay');
    if (ok) {
      state = AppLockState.unlocked;
      await prefs.touchLastActive();
    }
    return ok;
  }

  Future<bool> unlockWithPin(String pin) async {
    final verified = await _ref.read(authApiProvider).verifyPin(pin);
    if (verified) {
      state = AppLockState.unlocked;
      await _ref.read(appPreferencesProvider).touchLastActive();
    }
    return verified;
  }

  void lockNow() {
    state = AppLockState.locked;
  }
}

final appLockControllerProvider = StateNotifierProvider<AppLockController, AppLockState>(
  (ref) => AppLockController(ref),
);
