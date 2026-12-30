import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:uuid/uuid.dart';

/// Wraps platform keystore/keychain storage for auth tokens. Per
/// 06_Mobile_Web_Application_Structure.md Section 2.2: tokens are never
/// held in plain SharedPreferences.
class SecureTokenStorage {
  SecureTokenStorage({FlutterSecureStorage? storage})
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
            );

  final FlutterSecureStorage _storage;

  static const _accessTokenKey = 'beelapay.accessToken';
  static const _refreshTokenKey = 'beelapay.refreshToken';
  static const _deviceFingerprintKey = 'beelapay.deviceFingerprint';

  Future<void> saveTokens({required String accessToken, required String refreshToken}) async {
    await _storage.write(key: _accessTokenKey, value: accessToken);
    await _storage.write(key: _refreshTokenKey, value: refreshToken);
  }

  Future<String?> readAccessToken() => _storage.read(key: _accessTokenKey);
  Future<String?> readRefreshToken() => _storage.read(key: _refreshTokenKey);

  Future<void> clear() async {
    await _storage.delete(key: _accessTokenKey);
    await _storage.delete(key: _refreshTokenKey);
    // Deliberately NOT clearing the device fingerprint on logout — it
    // identifies this installation across sessions (brief item 11: "device
    // registration and session management"), matching the web client's
    // localStorage-persisted fingerprint (web/client/src/features/auth/device.js).
  }

  /// A stable per-installation fingerprint, generated once and persisted in
  /// the platform keystore/keychain. Mirrors
  /// web/client/src/features/auth/device.js's localStorage-based fingerprint.
  Future<String> readOrCreateDeviceFingerprint() async {
    final existing = await _storage.read(key: _deviceFingerprintKey);
    if (existing != null) return existing;

    final generated = const Uuid().v4();
    await _storage.write(key: _deviceFingerprintKey, value: generated);
    return generated;
  }
}
