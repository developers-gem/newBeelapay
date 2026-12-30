import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/network/network_exception.dart';
import '../../../core/security/app_lock_controller.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/auth_page.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/pin_dots_input.dart';
import '../../../demo/demo_mode.dart';
import '../application/auth_providers.dart';

/// Where customers live: the ISO code the API takes, the name, the dialling code.
const _countries = [
  ('SS', 'South Sudan', '+211'), ('UG', 'Uganda', '+256'), ('KE', 'Kenya', '+254'), ('ET', 'Ethiopia', '+251'), ('SD', 'Sudan', '+249'), ('EG', 'Egypt', '+20'), //
  ('US', 'United States', '+1'), ('CA', 'Canada', '+1'), ('GB', 'United Kingdom', '+44'), ('AU', 'Australia', '+61'),
];

/// Sign-up: details, then the code sent to the phone. The PIN is the third
/// step (PinSetupScreen). The code step belongs to the sign-up that sent it, so
/// it is a state of this screen and not a page of its own.
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _codeKey = GlobalKey<PinDotsInputState>();
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController(text: '+211 ');
  final _passwordController = TextEditingController();
  String _country = 'SS';
  bool _submitting = false;
  String? _error;
  String? _info;
  String? _devCode;

  String get _phone => ref.read(authControllerProvider).pendingPhone ?? _phoneController.text.replaceAll(' ', '');

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _submitting = true;
      _error = _info = null;
    });
    try {
      await action();
    } catch (error) {
      if (mounted) setState(() => _error = describeNetworkError(error).message);
      _codeKey.currentState?.clear();
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _register() async {
    if (!_formKey.currentState!.validate()) return;
    await _run(() async => _devCode = await ref.read(authControllerProvider.notifier).register(phone: _phone, legalName: _nameController.text.trim(), residenceCountry: _country, password: _passwordController.text));
  }

  // The router opens the PIN step as soon as the code is accepted.
  Future<void> _verify(String code) => _run(() async {
        ref.read(appLockControllerProvider.notifier).unlockForFreshSession();
        await ref.read(authControllerProvider.notifier).verifyRegistrationOtp(code);
      });

  Future<void> _resend() => _run(() async {
        final result = await ref.read(authApiProvider).requestOtp(phone: _phone, purpose: 'registration');
        _devCode = result['devCode'] as String?;
        _info = 'We sent a new code.';
      });

  void _changeCountry(String? code) {
    String dial(String? c) => _countries.firstWhere((e) => e.$1 == c).$3;
    // Changes the country code and keeps the rest of a number already typed.
    final typed = _phoneController.text.trim();
    final rest = typed.startsWith(dial(_country)) ? typed.substring(dial(_country).length).trim() : '';
    _phoneController.text = '${dial(code)} $rest';
    setState(() => _country = code!);
  }

  void _fillSample() {
    _nameController.text = 'Mary Akech';
    _phoneController.text = '+211 912 555 020';
    _passwordController.text = 'sample-password';
  }

  @override
  Widget build(BuildContext context) => ref.watch(authControllerProvider).status == AuthStatus.awaitingOtp ? _codeStep() : _detailsStep();

  Widget _detailsStep() => Form(
        key: _formKey,
        child: AuthPage(
          step: 1,
          title: 'Create your account',
          note: 'It takes about two minutes.',
          children: [
            TextFormField(
              controller: _nameController,
              textCapitalization: TextCapitalization.words,
              autofillHints: const [AutofillHints.name],
              decoration: const InputDecoration(labelText: 'Full name', helperText: 'As it is written on your ID'),
              validator: (value) => (value == null || value.trim().length < 2) ? 'Enter your full name' : null,
            ),
            const SizedBox(height: 14),
            DropdownButtonFormField<String>(
              value: _country,
              isExpanded: true,
              decoration: const InputDecoration(labelText: 'Where you live'),
              items: [for (final (code, name, _) in _countries) DropdownMenuItem(value: code, child: Text(name))],
              onChanged: _changeCountry,
            ),
            const SizedBox(height: 14),
            TextFormField(
              controller: _phoneController,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(labelText: 'Phone number', helperText: 'We will send a code to it'),
              validator: (_) => RegExp(r'^\+[1-9]\d{8,14}$').hasMatch(_phone) ? null : 'Enter the number with its country code',
            ),
            const SizedBox(height: 14),
            PasswordField(controller: _passwordController, helper: 'At least 10 characters', validator: (value) => (value == null || value.length < 10) ? 'At least 10 characters' : null),
            if (_error != null) ...[const SizedBox(height: 12), Text(_error!, style: const TextStyle(color: BeelapayColors.danger))],
            const SizedBox(height: 20),
            PrimaryButton(label: 'Continue', loading: _submitting, onPressed: _register),
            if (demoHelp) ...[const SizedBox(height: 10), OutlinedButton(onPressed: _submitting ? null : _fillSample, child: const Text('Fill in a sample person'))],
            const SizedBox(height: 8),
            TextButton(onPressed: () => context.go('/login'), child: const Text('Already have an account? Sign in')),
          ],
        ),
      );

  Widget _codeStep() => AuthPage(
        step: 2,
        title: 'Enter the code',
        note: 'We sent 6 digits to $_phone.',
        onBack: _submitting ? null : ref.read(authControllerProvider.notifier).changeRegistration,
        children: [
          if (_devCode != null) ...[DemoNote('Demo: your code is $_devCode. In real use it only comes by SMS.'), const SizedBox(height: 22)],
          PinDotsInput(key: _codeKey, length: 6, obscure: false, onCompleted: _verify),
          if (_submitting) ...[const SizedBox(height: 16), const LoadingView()],
          if (_error != null) ...[const SizedBox(height: 14), Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: BeelapayColors.danger))],
          if (_info != null) ...[const SizedBox(height: 14), Text(_info!, textAlign: TextAlign.center, style: const TextStyle(color: BeelapayColors.success))],
          const SizedBox(height: 10),
          TextButton(onPressed: _submitting ? null : _resend, child: const Text('Send the code again')),
        ],
      );
}
