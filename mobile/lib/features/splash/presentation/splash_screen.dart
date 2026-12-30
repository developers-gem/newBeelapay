import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/router/app_router.dart';
import '../../../core/storage/app_preferences.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../demo/demo_mode.dart';
import '../../auth/application/auth_providers.dart';
import '../../../core/security/app_lock_controller.dart';

/// Screen 1 — Splash. Decides, once, where the app actually opens: a real
/// decision (re-validates any stored session against the backend via
/// `bootstrap()`), not a decorative timer. Brief items this resolves:
/// onboarding-seen, stored session validity, and whether the app should
/// come up locked (needs the transaction PIN/biometric) before anything
/// else is shown.
class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _resolve());
  }

  Future<void> _resolve() async {
    final prefs = ref.read(appPreferencesProvider);
    await ref.read(authControllerProvider.notifier).bootstrap();
    if (!mounted) return;

    // The preview on the website opens the demo on a chosen screen: ?go=/business
    final go = demoMode ? Uri.base.queryParameters['go'] : null;
    if (go != null) {
      final auth = ref.read(authControllerProvider.notifier);
      if (go == '/register-code') await auth.register(phone: '+211912555020', legalName: 'Mary Akech', residenceCountry: 'SS', password: 'sample-password');
      if (go == '/register-code' || publicRoutes.contains(go)) {
        if (mounted) context.go(go == '/register-code' ? '/register' : go);
        return;
      }
      await prefs.setOnboardingSeen();
      await auth.login(phone: 'demo', password: 'demo');
      final lock = ref.read(appLockControllerProvider.notifier);
      go == '/app-lock' ? lock.lockNow() : lock.unlockForFreshSession();
      if (mounted) context.go(go);
      return;
    }

    final status = ref.read(authControllerProvider).status;
    if (!prefs.hasSeenOnboarding) {
      context.go('/onboarding');
      return;
    }
    if (status == AuthStatus.authenticated) {
      // Brief: "Automatic session expiry" applies from a cold start too —
      // if the device was last active longer ago than the lock window,
      // require the PIN/biometric before showing wallet content, exactly
      // as if the app had been resumed from the background.
      if (prefs.lastActiveAt == null) {
        ref.read(appLockControllerProvider.notifier).unlockForFreshSession();
      } else {
        await ref.read(appLockControllerProvider.notifier).onAppResumed();
      }
      context.go('/');
    } else {
      context.go('/login');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: BeelapayGradients.hero),
        child: const Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Image(image: AssetImage('assets/logo-full-white.png'), width: 290, semanticLabel: 'BeelaPay. We Pay 24/7'),
              SizedBox(height: 16),
              Text('Beyond Borders. Beyond Payments. Powering Africa.', style: TextStyle(color: Colors.white70, fontSize: 14)),
              SizedBox(height: 32),
              SizedBox(
                height: 28,
                width: 28,
                child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
