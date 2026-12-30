# iPhone app

Runs on iOS 15 and newer, as `africa.beelapay.mobile`. The Xcode project was generated with Flutter 3.50.4.

Apple only allows iPhone apps to be built on a Mac. **This project was prepared on Linux, so it has not been
compiled or run yet.** Expect that the first build may need small fixes.

## What you need

- A Mac with a current version of Xcode from the App Store. Open Xcode once so it finishes installing.
- [Flutter](https://docs.flutter.dev/get-started/install) 3.50 or newer, and CocoaPods (`brew install cocoapods`).
- An Apple account. A free one can put the app on your own iPhone for 7 days. TestFlight and the App
  Store need the Apple Developer Program, which has a yearly fee.

`flutter doctor` shows whether anything is missing.

## Try it in the simulator

```bash
cd mobile && flutter pub get
```

```bash
open -a Simulator && flutter run --dart-define=API_BASE_URL=https://example.com/api/v1
```

The simulator has no camera, so QR scanning needs a real iPhone.

## Put it on your iPhone

1. Open the project:

   ```bash
   open ios/Runner.xcworkspace
   ```

2. Select **Runner**, then **Signing & Capabilities**, and choose your team. With a free account, also change
   the bundle identifier to something of your own.
3. Connect the iPhone and turn on Developer Mode under Settings > Privacy & Security.
4. Run:

   ```bash
   flutter run --release --dart-define=API_BASE_URL=https://example.com/api/v1
   ```

## Send it to testers or the App Store

1. Create the app in [App Store Connect](https://appstoreconnect.apple.com) with the bundle identifier
   `africa.beelapay.mobile`.
2. Build:

   ```bash
   flutter build ipa --release --dart-define=API_BASE_URL=https://example.com/api/v1
   ```

3. Upload `build/ios/ipa/*.ipa` with Apple's Transporter app, then invite testers under TestFlight.

Raise `version` in `pubspec.yaml` before each upload. Apple expects finance apps to come from the company
that provides the service, from an organisation account, with its licences, so register the account in the
client's company name.

## Without a Mac

With the code on GitHub, the **iPhone app** workflow (`.github/workflows/ios.yml`) builds it on one of
GitHub's Macs, starts it in a simulator and saves a picture. That build is unsigned, so it can't be
installed on a phone.

## Not set up

Push notifications: they need a Firebase project and an Apple push key.
