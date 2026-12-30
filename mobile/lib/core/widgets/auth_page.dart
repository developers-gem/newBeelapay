import 'package:flutter/material.dart';
import '../theme/beelapay_theme.dart';

/// The frame of every screen before the app is open: the logo and a title on
/// indigo, and the form on a white sheet. [step] shows how far along sign-up is.
class AuthPage extends StatelessWidget {
  const AuthPage({super.key, required this.title, this.note, this.step, this.onBack, required this.children});
  final String title;
  final String? note;
  final int? step;
  final VoidCallback? onBack;
  final List<Widget> children;

  static const steps = 3;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: BeelapayColors.indigo700,
        body: Column(
          children: [
            SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 20, 22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        if (onBack != null) IconButton(onPressed: onBack, tooltip: 'Back', icon: const Icon(Icons.arrow_back_rounded, color: Colors.white)),
                        const Image(image: AssetImage('assets/logo-white.png'), height: 40, semanticLabel: 'BeelaPay'),
                        const Spacer(),
                        if (step != null) Text('Step $step of $steps', style: const TextStyle(color: Color(0xFFD9D4F7), fontSize: 13, fontWeight: FontWeight.w600)),
                      ],
                    ),
                    const SizedBox(height: 20),
                    Text(title, style: const TextStyle(color: Colors.white, fontSize: 28, height: 1.15, fontWeight: FontWeight.w800, letterSpacing: -.5)),
                    if (note != null) ...[const SizedBox(height: 6), Text(note!, style: const TextStyle(color: Color(0xFFD9D4F7), fontSize: 15))],
                    if (step != null) ...[
                      const SizedBox(height: 16),
                      Row(children: [
                        for (var i = 1; i <= steps; i++)
                          Expanded(
                            child: Container(
                              height: 5,
                              margin: EdgeInsets.only(right: i == steps ? 0 : 6),
                              decoration: BoxDecoration(color: i <= step! ? BeelapayColors.mint : BeelapayColors.indigo500, borderRadius: BorderRadius.circular(BeelapayRadii.pill)),
                            ),
                          ),
                      ]),
                    ],
                  ],
                ),
              ),
            ),
            Expanded(
              child: Container(
                width: double.infinity,
                clipBehavior: Clip.antiAlias,
                decoration: const BoxDecoration(color: BeelapayColors.surface50, borderRadius: BorderRadius.vertical(top: Radius.circular(26))),
                child: SafeArea(
                  top: false,
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 26, 20, 24),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
                  ),
                ),
              ),
            ),
          ],
        ),
      );
}

/// Shows sandbox codes and other help that exists only outside real use.
class DemoNote extends StatelessWidget {
  const DemoNote(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: BeelapayColors.mint100, borderRadius: BorderRadius.circular(BeelapayRadii.sm)),
        child: Text(text, style: const TextStyle(color: BeelapayColors.mintInk, fontSize: 13, fontWeight: FontWeight.w600)),
      );
}

/// A password box with a button that shows what was typed.
class PasswordField extends StatefulWidget {
  const PasswordField({super.key, required this.controller, this.label = 'Password', this.helper, this.validator});
  final TextEditingController controller;
  final String label;
  final String? helper;
  final FormFieldValidator<String>? validator;

  @override
  State<PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<PasswordField> {
  bool _hidden = true;

  @override
  Widget build(BuildContext context) => TextFormField(
        controller: widget.controller,
        obscureText: _hidden,
        decoration: InputDecoration(
          labelText: widget.label,
          helperText: widget.helper,
          suffixIcon: IconButton(
            tooltip: _hidden ? 'Show password' : 'Hide password',
            icon: Icon(_hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined),
            onPressed: () => setState(() => _hidden = !_hidden),
          ),
        ),
        validator: widget.validator,
      );
}
