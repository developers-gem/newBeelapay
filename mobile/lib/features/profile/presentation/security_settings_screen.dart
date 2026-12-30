import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/storage/app_preferences.dart';
import '../../../core/security/biometric_service.dart';
import '../../auth/application/auth_providers.dart';

/// Screen 25 — Security settings (brief: "Biometric authentication where
/// supported... Device/session management"). Every control here acts on a
/// real backend record or a real platform capability — biometric toggle
/// only enables after `BiometricService` confirms the device actually
/// supports it, and the device list/revoke calls hit `/me/devices`.
class SecuritySettingsScreen extends ConsumerStatefulWidget {
  const SecuritySettingsScreen({super.key});

  @override
  ConsumerState<SecuritySettingsScreen> createState() => _SecuritySettingsScreenState();
}

class _SecuritySettingsScreenState extends ConsumerState<SecuritySettingsScreen> {
  final _biometrics = BiometricService();
  List<dynamic> _devices = [];
  bool _loading = true;
  bool _biometricSupported = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        ref.read(authApiProvider).listDevices(),
        _biometrics.isSupported(),
      ]);
      if (mounted) {
        setState(() {
          _devices = results[0] as List<dynamic>;
          _biometricSupported = results[1] as bool;
        });
      }
    } catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _toggleBiometric(bool enable) async {
    final prefs = ref.read(appPreferencesProvider);
    if (enable) {
      final ok = await _biometrics.authenticate(reason: 'Confirm it is you to enable biometric unlock');
      if (!ok) return;
    }
    await prefs.setBiometricEnabled(enable);
    setState(() {});
  }

  Future<void> _revokeDevice(String deviceId) async {
    try {
      await ref.read(authApiProvider).revokeDevice(deviceId);
      await _load();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not revoke that device.')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: LoadingView());
    final prefs = ref.watch(appPreferencesProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Security')),
      body: _error != null
          ? ErrorRetryView(error: _error!, onRetry: _load)
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text('Unlocking', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                SectionCard(
                  child: Column(
                    children: [
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        title: const Text('Unlock with fingerprint or face'),
                        subtitle: Text(
                          _biometricSupported
                              ? 'Use your face or fingerprint to unlock the app'
                              : 'Not supported on this device',
                        ),
                        value: prefs.biometricEnabled,
                        onChanged: _biometricSupported ? _toggleBiometric : null,
                      ),
                      const Divider(height: 1),
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: const Text('Change PIN'),
                        trailing: const Icon(Icons.chevron_right_rounded),
                        onTap: () => context.push('/pin-setup?change=true'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 24),
                Text('Phones and computers signed in', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                if (_devices.isEmpty)
                  const EmptyState(icon: Icons.devices_other_rounded, title: 'No active devices')
                else
                  for (final raw in _devices)
                    Builder(builder: (context) {
                      final device = raw as Map<String, dynamic>;
                      return SectionCard(
                        child: Row(
                          children: [
                            const Icon(Icons.smartphone_rounded, color: BeelapayColors.ink500),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(device['name'] as String? ?? 'Device', style: const TextStyle(fontWeight: FontWeight.w700)),
                                  Text(
                                    'Last seen: ${(device['lastSeenAt'] as String? ?? 'unknown').split('T').first}',
                                    style: const TextStyle(color: BeelapayColors.ink500, fontSize: 12),
                                  ),
                                ],
                              ),
                            ),
                            TextButton(
                              onPressed: () => _revokeDevice(device['id'] as String),
                              child: const Text('Sign out'),
                            ),
                          ],
                        ),
                      );
                    }),
              ],
            ),
    );
  }
}
