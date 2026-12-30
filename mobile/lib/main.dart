import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'core/router/app_router.dart';
import 'core/theme/beelapay_theme.dart';
import 'core/storage/app_preferences.dart';
import 'core/security/app_lock_controller.dart';
import 'core/deeplink/deep_link_service.dart';
import 'demo/demo_mode.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();

  // Firebase.initializeApp() and PushNotificationService.initialize() are
  // wired in once real Firebase project credentials exist — not invented
  // here (see root README "Outstanding decisions").
  runApp(
    ProviderScope(
      overrides: [
        appPreferencesProvider.overrideWithValue(AppPreferences(prefs)),
      ],
      child: const BeelapayApp(),
    ),
  );
}

class BeelapayApp extends ConsumerStatefulWidget {
  const BeelapayApp({super.key});

  @override
  ConsumerState<BeelapayApp> createState() => _BeelapayAppState();
}

class _BeelapayAppState extends ConsumerState<BeelapayApp> with WidgetsBindingObserver {
  DeepLinkService? _deepLinkService;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => _initDeepLinks());
  }

  Future<void> _initDeepLinks() async {
    final service = ref.read(deepLinkServiceProvider);
    _deepLinkService = service;
    final router = ref.read(appRouterProvider);
    await service.initialize((uri) {
      final route = resolveDeepLinkToRoute(uri);
      if (route != null) router.push(route);
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _deepLinkService?.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (demoMode) return; // nothing to protect, and a browser reports every tab switch
    final controller = ref.read(appLockControllerProvider.notifier);
    if (state == AppLifecycleState.resumed) {
      controller.onAppResumed();
    } else if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive) {
      controller.onAppPaused();
    }
  }

  @override
  Widget build(BuildContext context) {
    final router = ref.watch(appRouterProvider);

    return MaterialApp.router(
      title: 'BeelaPay',
      debugShowCheckedModeBanner: false,
      theme: BeelapayTheme.light(),
      routerConfig: router,
    );
  }
}
