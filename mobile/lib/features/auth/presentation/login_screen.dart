import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/network_exception.dart';
import '../../../core/security/app_lock_controller.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/auth_page.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../demo/demo_mode.dart';
import '../application/auth_providers.dart';

/// Sign in with a phone number and password. After this the app opens with the
/// PIN, a fingerprint or a face (AppLockScreen), until the person signs out.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _phoneController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _submitting = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (ref.read(authControllerProvider).sessionExpired) {
        setState(() => _errorMessage = 'Your session has expired. Please sign in again.');
        ref.read(authControllerProvider.notifier).acknowledgeSessionExpiredMessage();
      }
    });
  }

  @override
  void dispose() {
    _phoneController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit({bool demo = false}) async {
    if (demo) {
      _phoneController.text = '+211912555010';
      _passwordController.text = 'demo-only';
    }
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _errorMessage = null;
    });
    try {
      // Unlocked first: the router moves on as soon as the sign-in is done.
      ref.read(appLockControllerProvider.notifier).unlockForFreshSession();
      await ref.read(authControllerProvider.notifier).login(phone: _phoneController.text.replaceAll(' ', ''), password: _passwordController.text);
    } catch (error) {
      if (mounted) setState(() => _errorMessage = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) => Form(
        key: _formKey,
        child: AuthPage(
          title: 'Welcome back',
          note: 'Sign in to your BeelaPay account.',
          children: [
            TextFormField(
              controller: _phoneController,
              keyboardType: TextInputType.phone,
              autofillHints: const [AutofillHints.telephoneNumber],
              decoration: const InputDecoration(labelText: 'Phone number', hintText: '+211 900 000 000'),
              validator: (value) => (value == null || value.trim().length < 8) ? 'Enter a valid phone number' : null,
            ),
            const SizedBox(height: 16),
            PasswordField(controller: _passwordController, validator: (value) => (value == null || value.isEmpty) ? 'Password is required' : null),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(onPressed: () => context.push('/forgot-password'), child: const Text('Forgot password?')),
            ),
            if (_errorMessage != null) Text(_errorMessage!, style: const TextStyle(color: BeelapayColors.danger)),
            const SizedBox(height: 8),
            PrimaryButton(label: 'Sign in', loading: _submitting, onPressed: _submit),
            if (demoHelp) ...[
              const SizedBox(height: 10),
              OutlinedButton(onPressed: _submitting ? null : () => _submit(demo: true), child: const Text('Open the demo account')),
            ],
            const SizedBox(height: 12),
            TextButton(onPressed: () => context.go('/register'), child: const Text('New to BeelaPay? Create an account')),
          ],
        ),
      );
}
