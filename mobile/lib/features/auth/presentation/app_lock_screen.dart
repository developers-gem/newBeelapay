import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/storage/app_preferences.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/auth_page.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/pin_dots_input.dart';
import '../../../demo/demo_mode.dart';
import '../../../core/security/app_lock_controller.dart';
import '../application/auth_providers.dart';

/// The re-authentication gate shown whenever [AppLockState.locked] is
/// active (brief: "Automatic session expiry" + biometric/PIN unlock). The
/// router keeps the person here until they succeed — there is no way to
/// dismiss it without unlocking, since the content behind it is their
/// financial data.
class AppLockScreen extends ConsumerStatefulWidget {
  const AppLockScreen({super.key});

  @override
  ConsumerState<AppLockScreen> createState() => _AppLockScreenState();
}

class _AppLockScreenState extends ConsumerState<AppLockScreen> {
  String? _error;
  bool _checking = false;
  final _pinKey = GlobalKey<PinDotsInputState>();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _tryBiometricFirst());
  }

  Future<void> _tryBiometricFirst() async {
    final ok = await ref.read(appLockControllerProvider.notifier).tryBiometricUnlock();
    if (!ok && mounted) setState(() {});
  }

  Future<void> _onPinEntered(String pin) async {
    setState(() {
      _checking = true;
      _error = null;
    });
    final ok = await ref.read(appLockControllerProvider.notifier).unlockWithPin(pin);
    if (!mounted) return;
    if (!ok) {
      setState(() {
        _error = 'Incorrect PIN. Please try again.';
        _checking = false;
      });
      _pinKey.currentState?.clear();
    }
  }

  @override
  Widget build(BuildContext context) {
    final biometricEnabled = ref.watch(appPreferencesProvider).biometricEnabled;
    final legalName = ref.watch(authControllerProvider).profile?['legalName'] as String?;

    return AuthPage(
      title: legalName == null ? 'Welcome back' : 'Welcome back, ${legalName.split(' ').first}',
      note: 'Enter your PIN to open BeelaPay.',
      children: [
        if (demoHelp) ...[const DemoNote('Demo: any 4 digits work.'), const SizedBox(height: 22)],
        PinDotsInput(key: _pinKey, length: 4, onCompleted: _onPinEntered),
        if (_checking) ...[const SizedBox(height: 16), const LoadingView()],
        if (_error != null) ...[
          const SizedBox(height: 16),
          Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: BeelapayColors.danger)),
        ],
        if (biometricEnabled || demoMode) ...[
          const SizedBox(height: 16),
          OutlinedButton.icon(
            // A browser has no fingerprint reader, so the demo simply opens.
            onPressed: demoMode ? ref.read(appLockControllerProvider.notifier).unlockForFreshSession : _tryBiometricFirst,
            icon: const Icon(Icons.fingerprint_rounded),
            label: const Text('Use fingerprint or face'),
          ),
        ],
        const SizedBox(height: 8),
        TextButton(onPressed: () => ref.read(authControllerProvider.notifier).logout(), child: const Text('Not you? Sign out')),
      ],
    );
  }
}
