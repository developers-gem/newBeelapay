import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../network/network_exception.dart';
import '../theme/beelapay_theme.dart';
import 'beelapay_widgets.dart';

/// One text box on an [showActionSheet]. [validate] returns what is wrong.
class SheetField {
  const SheetField(this.label, {this.initial = '', this.amount = false, this.digits = false, this.pin = false, this.maxLength, this.validate});

  /// The transaction PIN: four to six digits, hidden while typing.
  const SheetField.pin()
      : this('Transaction PIN', pin: true, maxLength: 6);

  final String label;
  final String initial;
  final bool amount;

  /// Whole numbers only, such as a day of the month.
  final bool digits;
  final bool pin;
  final int? maxLength;
  final String? Function(String value)? validate;

  String? check(String value) {
    if (pin) return RegExp(r'^\d{4,6}$').hasMatch(value) ? null : 'Enter your 4 to 6 digit PIN.';
    return validate?.call(value);
  }
}

/// Asks for [fields], runs [onSubmit] with what was typed (in the same
/// order), and closes only when it succeeds, so a wrong PIN can be tried
/// again. Returns true when it succeeded.
Future<bool> showActionSheet(
  BuildContext context, {
  required String title,
  String? message,
  required String action,
  required List<SheetField> fields,
  required Future<void> Function(List<String> values) onSubmit,
}) async =>
    await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _ActionSheet(title: title, message: message, action: action, fields: fields, onSubmit: onSubmit),
    ) ??
    false;

class _ActionSheet extends StatefulWidget {
  const _ActionSheet({required this.title, this.message, required this.action, required this.fields, required this.onSubmit});

  final String title;
  final String? message;
  final String action;
  final List<SheetField> fields;
  final Future<void> Function(List<String> values) onSubmit;

  @override
  State<_ActionSheet> createState() => _ActionSheetState();
}

class _ActionSheetState extends State<_ActionSheet> {
  final _form = GlobalKey<FormState>();
  late final _controllers = [for (final f in widget.fields) TextEditingController(text: f.initial)];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in _controllers) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.onSubmit([for (final c in _controllers) c.text.trim()]);
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = describeNetworkError(error).message;
      });
      for (var i = 0; i < widget.fields.length; i++) {
        if (widget.fields[i].pin) _controllers[i].clear();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(24, 24, 24, 24 + MediaQuery.viewInsetsOf(context).bottom),
        child: Form(
          key: _form,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(widget.title, style: Theme.of(context).textTheme.titleLarge),
              if (widget.message != null) ...[const SizedBox(height: 8), Text(widget.message!)],
              for (var i = 0; i < widget.fields.length; i++) ...[
                const SizedBox(height: 16),
                TextFormField(
                  controller: _controllers[i],
                  decoration: InputDecoration(labelText: widget.fields[i].label, counterText: ''),
                  obscureText: widget.fields[i].pin,
                  maxLength: widget.fields[i].maxLength,
                  keyboardType: widget.fields[i].pin || widget.fields[i].digits
                      ? TextInputType.number
                      : widget.fields[i].amount
                          ? const TextInputType.numberWithOptions(decimal: true)
                          : null,
                  inputFormatters: [if (widget.fields[i].pin || widget.fields[i].digits) FilteringTextInputFormatter.digitsOnly],
                  validator: (value) => widget.fields[i].check((value ?? '').trim()),
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!, style: const TextStyle(color: BeelapayColors.danger)),
              ],
              const SizedBox(height: 20),
              PrimaryButton(label: widget.action, loading: _busy, onPressed: _submit),
            ],
          ),
        ),
      ),
    );
  }
}
