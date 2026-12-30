package africa.beelapay.mobile

import io.flutter.embedding.android.FlutterFragmentActivity

/// No custom platform-channel code is needed yet — every brief capability
/// (camera, biometrics, push, secure storage, connectivity, deep links)
/// is already covered by a well-maintained Flutter plugin (image_picker,
/// local_auth, firebase_messaging, flutter_secure_storage,
/// connectivity_plus, app_links respectively), so this stays empty rather
/// than growing speculative native code with nothing to call it. It must be
/// a FlutterFragmentActivity: local_auth cannot show the biometric prompt
/// from a plain FlutterActivity.
class MainActivity : FlutterFragmentActivity()
