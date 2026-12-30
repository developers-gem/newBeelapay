import '../../../demo/demo_backend.dart';
import '../../../demo/demo_mode.dart';
import '../../../demo/demo_store.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/storage/secure_token_storage.dart';
import '../data/auth_api.dart';

final secureTokenStorageProvider = Provider<SecureTokenStorage>((ref) => demoMode ? DemoTokenStorage() : SecureTokenStorage());

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(
    baseUrl: defaultApiBaseUrl(),
    answerWith: demoMode ? DemoBackend(ref.read(demoStoreProvider)) : null,
    tokenStorage: ref.watch(secureTokenStorageProvider),
    onSessionExpired: () => ref.read(authControllerProvider.notifier).handleSessionExpired(),
  );
});

final authApiProvider = Provider<AuthApi>(
  (ref) => AuthApi(ref.watch(apiClientProvider), ref.watch(secureTokenStorageProvider)),
);

enum AuthStatus { unknown, authenticated, unauthenticated, awaitingOtp }

class AuthState {
  const AuthState({required this.status, this.profile, this.pendingPhone, this.sessionExpired = false});

  final AuthStatus status;
  final Map<String, dynamic>? profile;
  final String? pendingPhone; // phone awaiting OTP verification, during registration
  final bool sessionExpired; // set true only by handleSessionExpired(), shown once on the login screen then cleared

  AuthState copyWith({AuthStatus? status, Map<String, dynamic>? profile, String? pendingPhone, bool? sessionExpired}) =>
      AuthState(
        status: status ?? this.status,
        profile: profile ?? this.profile,
        pendingPhone: pendingPhone ?? this.pendingPhone,
        sessionExpired: sessionExpired ?? this.sessionExpired,
      );
}

class AuthController extends StateNotifier<AuthState> {
  AuthController(this._ref) : super(const AuthState(status: AuthStatus.unknown));

  final Ref _ref;

  /// Step 1 of registration (brief items 1-2): create the account and
  /// trigger an OTP send. Returns the sandbox dev code when present (never
  /// outside dev/test environments — see smsAdapter.js).
  Future<String?> register({
    required String phone,
    required String legalName,
    required String residenceCountry,
    required String password,
    String? email,
  }) async {
    final result = await _ref.read(authApiProvider).register(
          phone: phone,
          legalName: legalName,
          residenceCountry: residenceCountry,
          password: password,
          email: email,
        );
    state = AuthState(status: AuthStatus.awaitingOtp, pendingPhone: phone);
    return result['devCode'] as String?;
  }

  /// Back from the code to the details, for example to correct the number.
  void changeRegistration() => state = const AuthState(status: AuthStatus.unauthenticated);

  /// The PIN was saved: the router stops asking for one.
  void pinCreated() => state = state.copyWith(profile: {...?state.profile, 'hasPin': true});

  /// Step 2: verifying the registration OTP activates the account and
  /// establishes the session in one step (brief item 3).
  Future<void> verifyRegistrationOtp(String code) async {
    final phone = state.pendingPhone;
    if (phone == null) throw StateError('No registration in progress');
    final result = await _ref.read(authApiProvider).verifyOtp(
          phone: phone,
          code: code,
          purpose: 'registration',
        );
    await _persistSession(result);
  }

  /// Called once from the splash screen (brief item 1). Decides whether a
  /// stored session is still usable without ever trusting a locally-cached
  /// "logged in" flag — it always re-validates against the real backend
  /// (`GET /me`), since a token can have been revoked/expired server-side
  /// since the app was last open.
  Future<void> bootstrap() async {
    final hasTokens = await _ref.read(secureTokenStorageProvider).readAccessToken() != null;
    if (!hasTokens) {
      state = const AuthState(status: AuthStatus.unauthenticated);
      return;
    }
    try {
      final profile = await _ref.read(authApiProvider).me();
      state = AuthState(status: AuthStatus.authenticated, profile: profile);
    } catch (_) {
      await _ref.read(secureTokenStorageProvider).clear();
      state = const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  Future<void> login({required String phone, required String password}) async {
    final result = await _ref.read(authApiProvider).login(phone: phone, password: password);
    await _persistSession(result);
  }

  Future<void> logout() async {
    final refreshToken = await _ref.read(secureTokenStorageProvider).readRefreshToken();
    try {
      if (refreshToken != null) await _ref.read(authApiProvider).logout(refreshToken);
    } catch (_) {
      // Best-effort server-side revocation — the local session clears either way.
    }
    await _ref.read(secureTokenStorageProvider).clear();
    state = const AuthState(status: AuthStatus.unauthenticated);
  }

  /// Brief: "Handle ... session expiration." Called once a 401 has already
  /// survived a refresh-token attempt (see ApiClient.onSessionExpired) —
  /// the local session is genuinely over, so this mirrors `logout()`'s end
  /// state but is distinguished by `sessionExpired: true` so the login
  /// screen can show "Your session has expired, please log in again"
  /// instead of a plain empty login form.
  void handleSessionExpired() {
    if (state.status != AuthStatus.authenticated) return;
    state = const AuthState(status: AuthStatus.unauthenticated, sessionExpired: true);
  }

  void acknowledgeSessionExpiredMessage() {
    state = state.copyWith(sessionExpired: false);
  }

  Future<void> refreshProfile() async {
    final profile = await _ref.read(authApiProvider).me();
    state = state.copyWith(profile: profile);
  }

  Future<void> _persistSession(Map<String, dynamic> tokens) async {
    await _ref.read(secureTokenStorageProvider).saveTokens(
          accessToken: tokens['accessToken'] as String,
          refreshToken: tokens['refreshToken'] as String,
        );
    final profile = tokens['profile'] as Map<String, dynamic>? ?? await _ref.read(authApiProvider).me();
    state = AuthState(status: AuthStatus.authenticated, profile: profile);
  }
}

final authControllerProvider = StateNotifierProvider<AuthController, AuthState>(
  (ref) => AuthController(ref),
);
