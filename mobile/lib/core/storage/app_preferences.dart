import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Small, explicitly NON-sensitive local flags (SharedPreferences, not the
/// platform keystore — nothing here is a secret). Tokens, the device
/// fingerprint and anything else sensitive stay in SecureTokenStorage.
class AppPreferences {
  AppPreferences(this._prefs);

  final SharedPreferences _prefs;

  static const _onboardingSeenKey = 'beelapay.onboardingSeen';
  static const _biometricEnabledKey = 'beelapay.biometricEnabled';
  static const _lastActiveAtKey = 'beelapay.lastActiveAtMillis';

  bool get hasSeenOnboarding => _prefs.getBool(_onboardingSeenKey) ?? false;
  Future<void> setOnboardingSeen() => _prefs.setBool(_onboardingSeenKey, true);

  bool get biometricEnabled => _prefs.getBool(_biometricEnabledKey) ?? false;
  Future<void> setBiometricEnabled(bool value) => _prefs.setBool(_biometricEnabledKey, value);

  /// Used for auto session-expiry (brief: "Automatic session expiry") — the
  /// app lock screen re-asks for the PIN/biometric once the app has been
  /// backgrounded past a threshold, independent of the (separate,
  /// server-side) refresh-token expiry.
  DateTime? get lastActiveAt {
    final millis = _prefs.getInt(_lastActiveAtKey);
    return millis == null ? null : DateTime.fromMillisecondsSinceEpoch(millis);
  }

  Future<void> touchLastActive() => _prefs.setInt(_lastActiveAtKey, DateTime.now().millisecondsSinceEpoch);
}

/// Overridden with a real SharedPreferences instance during app startup
/// (see main.dart) — kept as a late-initialized provider so every other
/// provider can simply `ref.watch(appPreferencesProvider)` synchronously.
final appPreferencesProvider = Provider<AppPreferences>((ref) {
  throw UnimplementedError('appPreferencesProvider must be overridden in main() after SharedPreferences.getInstance()');
});
