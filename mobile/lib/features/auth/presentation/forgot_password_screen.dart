import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/auth_page.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/network/network_exception.dart';
import '../application/auth_providers.dart';

/// Reachable from Login's "Forgot password?" — a real two-step flow
/// (request a reset code by phone, then set a new password with it), not a
/// placeholder link. Mirrors web/client's forgot/reset-password pages.
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _phoneController = TextEditingController();
  final _codeController = TextEditingController();
  final _newPasswordController = TextEditingController();
  bool _codeRequested = false;
  bool _done = false;
  bool _submitting = false;
  String? _error;
  String? _devCode;

  String get _phone => _phoneController.text.replaceAll(' ', '');

  @override
  void dispose() {
    _phoneController.dispose();
    _codeController.dispose();
    _newPasswordController.dispose();
    super.dispose();
  }

  Future<void> _requestCode() async {
    if (_phone.length < 8) return setState(() => _error = 'Enter a valid phone number');
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final result = await ref.read(authApiProvider).forgotPassword(_phone);
      setState(() {
        _codeRequested = true;
        _devCode = result['devCode'] as String?;
      });
    } catch (error) {
      setState(() => _error = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _resetPassword() async {
    if (!RegExp(r'^\d{6}$').hasMatch(_codeController.text)) return setState(() => _error = 'Enter the 6-digit code');
    if (_newPasswordController.text.length < 10) return setState(() => _error = 'Use at least 10 characters for the password');
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await ref.read(authApiProvider).resetPassword(
            phone: _phone,
            code: _codeController.text.trim(),
            newPassword: _newPasswordController.text,
          );
      setState(() => _done = true);
    } catch (error) {
      setState(() => _error = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_done) {
      return AuthPage(
        title: 'Password changed',
        note: 'Sign in with your new password.',
        children: [
          const Icon(Icons.check_circle_rounded, color: BeelapayColors.success, size: 72),
          const SizedBox(height: 24),
          PrimaryButton(label: 'Sign in', onPressed: () => context.go('/login')),
        ],
      );
    }
    return AuthPage(
      title: _codeRequested ? 'Choose a new password' : 'Forgot your password?',
      note: _codeRequested ? 'We sent a code to ${_phoneController.text.trim()}.' : 'We will text you a code to set a new one.',
      onBack: () => _codeRequested ? setState(() => _codeRequested = false) : (context.canPop() ? context.pop() : context.go('/login')),
      children: [
        if (!_codeRequested)
          TextField(
            controller: _phoneController,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(labelText: 'Phone number', hintText: '+211 900 000 000'),
          )
        else ...[
          if (_devCode != null) ...[DemoNote('Demo: your code is $_devCode. In real use it only comes by SMS.'), const SizedBox(height: 18)],
          TextField(
            controller: _codeController,
            keyboardType: TextInputType.number,
            maxLength: 6,
            decoration: const InputDecoration(labelText: 'Code from the SMS', counterText: ''),
          ),
          const SizedBox(height: 14),
          PasswordField(controller: _newPasswordController, label: 'New password', helper: 'At least 10 characters'),
        ],
        if (_error != null) ...[const SizedBox(height: 12), Text(_error!, style: const TextStyle(color: BeelapayColors.danger))],
        const SizedBox(height: 20),
        PrimaryButton(label: _codeRequested ? 'Save new password' : 'Send code', loading: _submitting, onPressed: _codeRequested ? _resetPassword : _requestCode),
      ],
    );
  }
}
