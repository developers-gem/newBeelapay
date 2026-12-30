# Beelapay Mobile

Flutter/Dart customer mobile app (Android + iOS). Feature-based architecture, Riverpod for state management, Dio for networking, platform-secure storage for tokens.

## What's implemented in this foundations phase

- App shell + routing (`go_router`) with redirect-based auth guarding.
- Auth feature (M01/M02 — see `web/documentation/10_M01_M02_Identity_KYC_Implementation.md`):
  - Two-step registration (create account → verify phone via OTP) mirroring `web/client`'s flow.
  - Login, logout (server-side session revocation), forgot/reset password.
  - Transaction PIN creation, on the Profile screen.
  - Profile screen: account details, PIN, and device/session list with per-device revoke.
  - KYC screen: document upload (via `image_picker`), submission, and status/history display.
  - Consent management is web-only in this foundations phase (not yet ported to a mobile screen) — tracked below.
- `ApiClient` (Dio): correlation-id header on every request, automatic access-token attachment, 401 → refresh-token rotation → retry — mirrors `web/client/src/api/client.js` exactly. A per-installation device fingerprint is generated once and kept in secure storage (`SecureTokenStorage.readOrCreateDeviceFingerprint`), sent with login/OTP-verify calls for device/session management (mirrors `web/client/src/features/auth/device.js`'s localStorage fingerprint).
- Secure token storage via `flutter_secure_storage` (platform keystore/keychain, never plaintext).
- Push notification abstraction (`PushNotificationService` interface + a Firebase-backed implementation) — not wired to a real Firebase project (no credentials exist yet; see root README).
- Theme (`BeelapayTheme`) hand-mirroring the web app's Tailwind design tokens.

## Verification status

With Flutter 3.50.4, `dart analyze` reports no errors or warnings (style hints only), `flutter test` passes, and both the debug and release Android APKs build (arm64). **Not verified:** running on a device or emulator, `integration_test/`, and the iPhone app: its Xcode project is ready, but compiling it needs a Mac. See `ios/README.md`.

## Local development

Requires Flutter 3.50 or newer (the Android project uses AGP 9 / Gradle 9.5 / Kotlin 2.4) and JDK 17+. `pubspec.lock` is committed so everyone builds with the same package versions.

```bash
flutter pub get
flutter run
```

Android emulator reaches the API host via `10.0.2.2` (see `core/network/api_client.dart`); iOS simulator uses `localhost` directly.

## Testing

```bash
flutter test
```

## Outstanding / not decided here

- Firebase project (push notifications) is not created; `firebase_messaging`/`firebase_core` are dependencies but have no real project config.
- Environment-variable injection strategy (`--dart-define` vs. a config package) is not finalized.
- Consent management (brief item 13) has no mobile screen yet — only the web app exposes it in this phase.
