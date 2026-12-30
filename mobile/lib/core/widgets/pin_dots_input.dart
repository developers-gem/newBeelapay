import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../demo/demo_mode.dart';
import '../theme/beelapay_theme.dart';

/// A numeric-only entry field rendered as masked dots for the transaction
/// PIN, or as boxes with the digits in them (`obscure: false`) for a texted code — the underlying
/// [TextField] is kept off-screen/invisible so the platform's real numeric
/// keyboard still drives it, while [digits] is what's actually displayed.
class PinDotsInput extends StatefulWidget {
  const PinDotsInput({
    super.key,
    required this.length,
    required this.onCompleted,
    this.onChanged,
    this.obscure = true,
    this.autofocus = true,
  });

  final int length;
  final ValueChanged<String> onCompleted;
  final ValueChanged<String>? onChanged;
  final bool obscure;
  final bool autofocus;

  @override
  State<PinDotsInput> createState() => PinDotsInputState();
}

class PinDotsInputState extends State<PinDotsInput> {
  final _controller = TextEditingController();
  final _focusNode = FocusNode();

  @override
  void dispose() {
    _controller.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  void clear() => setState(_controller.clear);

  @override
  Widget build(BuildContext context) {
    final field = GestureDetector(
      onTap: () => _focusNode.requestFocus(),
      child: Stack(
        alignment: Alignment.center,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(widget.length, (i) {
              final filled = i < _controller.text.length;
              if (!widget.obscure) {
                return Flexible(
                  child: Container(
                    margin: const EdgeInsets.symmetric(horizontal: 4),
                    width: 44,
                    height: 54,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(BeelapayRadii.sm),
                      border: Border.all(color: i == _controller.text.length ? BeelapayColors.indigo700 : BeelapayColors.ink300, width: i == _controller.text.length ? 2 : 1),
                    ),
                    child: Text(filled ? _controller.text[i] : '', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: BeelapayColors.ink900)),
                  ),
                );
              }
              return Container(
                margin: const EdgeInsets.symmetric(horizontal: 8),
                width: 18,
                height: 18,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: filled ? BeelapayColors.indigo700 : BeelapayColors.surface100,
                  border: Border.all(color: filled ? BeelapayColors.indigo700 : BeelapayColors.ink300, width: 1.5),
                ),
              );
            }),
          ),
          Opacity(
            opacity: 0,
            child: SizedBox(
              width: 1,
              height: 1,
              child: TextField(
                controller: _controller,
                focusNode: _focusNode,
                autofocus: widget.autofocus && !demoMode,
                keyboardType: TextInputType.number,
                inputFormatters: [
                  FilteringTextInputFormatter.digitsOnly,
                  LengthLimitingTextInputFormatter(widget.length),
                ],
                onChanged: (value) {
                  setState(() {});
                  widget.onChanged?.call(value);
                  if (value.length == widget.length) widget.onCompleted(value);
                },
              ),
            ),
          ),
        ],
      ),
    );
    if (!demoMode) return field;
    // The demo also runs in a browser, where no phone keyboard opens.
    return Column(mainAxisSize: MainAxisSize.min, children: [
      field,
      const SizedBox(height: 14),
      for (final row in const ['123', '456', '789', ' 0<'])
        Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (final k in row.split(''))
            SizedBox(
              width: 88,
              height: 56,
              child: k == ' '
                  ? null
                  : TextButton(
                      onPressed: () => _press(k),
                      child: k == '<' ? const Icon(Icons.backspace_outlined, semanticLabel: 'Delete') : Text(k, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700)),
                    ),
            ),
        ]),
    ]);
  }

  void _press(String key) {
    final now = _controller.text;
    final next = key == '<' ? (now.isEmpty ? now : now.substring(0, now.length - 1)) : (now.length < widget.length ? now + key : now);
    if (next == now) return;
    setState(() => _controller.text = next);
    widget.onChanged?.call(next);
    if (next.length == widget.length) widget.onCompleted(next);
  }
}
