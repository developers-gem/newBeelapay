import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../theme/beelapay_theme.dart';

/// 24850000 to "248,500.00": for reading only, never for sending back.
String groupedMinor(num minor, {bool decimals = true}) {
  final negative = minor < 0;
  final value = minor.abs().round();
  final whole = '${value ~/ 100}'.replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]},');
  return '${negative ? '−' : ''}$whole${decimals ? '.${'${value % 100}'.padLeft(2, '0')}' : ''}';
}

String money(num minor, [String currency = 'SSP']) => '${groupedMinor(minor, decimals: currency != 'SSP' || minor % 100 != 0)} $currency';

/// "Today", "Yesterday", "24 Dec".
String friendlyDate(DateTime d) {
  final now = DateTime.now();
  final days = DateTime(now.year, now.month, now.day).difference(DateTime(d.year, d.month, d.day)).inDays;
  if (days == 0) return 'Today';
  if (days == 1) return 'Yesterday';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return '${d.day} ${months[d.month - 1]}';
}

const indigo = BeelapayColors.indigo700;
const _soft = TextStyle(color: BeelapayColors.ink500, fontSize: 13, height: 1.35);

/// A page with an indigo top that carries one big fact, then the content.
class HeroPage extends StatelessWidget {
  const HeroPage({super.key, required this.title, this.hero, required this.children, this.actions, this.bottom, this.padding = const EdgeInsets.fromLTRB(16, 20, 16, 28)});
  final String title;
  final Widget? hero;
  final List<Widget> children;
  final List<Widget>? actions;
  final Widget? bottom;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(title), actions: actions),
        bottomNavigationBar: bottom == null ? null : SafeArea(minimum: const EdgeInsets.fromLTRB(16, 8, 16, 12), child: bottom!),
        body: ListView(
          padding: EdgeInsets.zero,
          children: [
            if (hero != null)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(20, 6, 20, 26),
                decoration: const BoxDecoration(color: indigo, borderRadius: BorderRadius.vertical(bottom: Radius.circular(26))),
                child: DefaultTextStyle.merge(style: const TextStyle(color: Colors.white), child: hero!),
              ),
            Padding(padding: padding, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children)),
          ],
        ),
      );
}

/// The big figure on an indigo top.
class HeroFigure extends StatelessWidget {
  const HeroFigure({super.key, required this.label, required this.figure, this.note, this.trailing});
  final String label;
  final String figure;
  final String? note;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(label, style: const TextStyle(color: Color(0xFFD9D4F7), fontSize: 14)),
                const SizedBox(height: 2),
                FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(figure, style: const TextStyle(color: Colors.white, fontSize: 32, fontWeight: FontWeight.w800, letterSpacing: -.6))),
                if (note != null) Text(note!, style: const TextStyle(color: BeelapayColors.mint, fontSize: 13, fontWeight: FontWeight.w600)),
              ],
            ),
          ),
          if (trailing != null) trailing!,
        ],
      );
}

class Heading extends StatelessWidget {
  const Heading(this.text, {super.key, this.action, this.onAction, this.top = 26});
  final String text;
  final String? action;
  final VoidCallback? onAction;
  final double top;

  @override
  Widget build(BuildContext context) => Padding(
        padding: EdgeInsets.only(top: top, bottom: 10),
        child: Row(
          children: [
            Expanded(child: Text(text, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: BeelapayColors.ink900, letterSpacing: -.2))),
            if (action != null)
              GestureDetector(onTap: onAction, behavior: HitTestBehavior.opaque, child: Padding(padding: const EdgeInsets.all(4), child: Text(action!, style: const TextStyle(color: indigo, fontWeight: FontWeight.w700, fontSize: 14)))),
          ],
        ),
      );
}

/// White block with hairlines between its rows.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.children, this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 4), this.color = Colors.white, this.divided = true});
  final List<Widget> children;
  final EdgeInsets padding;
  final Color color;
  final bool divided;

  @override
  Widget build(BuildContext context) => Material(
        color: color,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18), side: BorderSide(color: color == Colors.white ? BeelapayColors.surface200 : color)),
        child: Padding(
          padding: padding,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final (i, child) in children.indexed) ...[if (i > 0 && divided) const Divider(height: 1), child],
            ],
          ),
        ),
      );
}

/// The app's icon style: an indigo line icon over an offset mint tile.
class Glyph extends StatelessWidget {
  const Glyph(this.icon, {super.key, this.size = 48, this.dark = false});
  final IconData icon;
  final double size;
  final bool dark;

  @override
  Widget build(BuildContext context) => SizedBox.square(
        dimension: size,
        child: Stack(children: [
          Positioned(right: 0, bottom: 0, child: Container(width: size * .62, height: size * .62, decoration: BoxDecoration(color: BeelapayColors.mint, borderRadius: BorderRadius.circular(size * .2)))),
          Container(
            width: size * .9,
            height: size * .9,
            decoration: BoxDecoration(color: dark ? BeelapayColors.indigo900 : BeelapayColors.indigo100, borderRadius: BorderRadius.circular(size * .28)),
            child: Icon(icon, size: size * .48, color: dark ? BeelapayColors.mint : indigo),
          ),
        ]),
      );
}

class PersonDot extends StatelessWidget {
  const PersonDot(this.name, {super.key, this.size = 44, this.onIndigo = false});
  final String name;
  final double size;
  final bool onIndigo;

  @override
  Widget build(BuildContext context) {
    final initials = name.split(' ').where((w) => w.isNotEmpty).take(2).map((w) => w[0].toUpperCase()).join();
    const pairs = [(BeelapayColors.indigo100, indigo), (BeelapayColors.mint, BeelapayColors.indigo900), (indigo, Colors.white), (Color(0xFFD9D4F7), BeelapayColors.indigo900)];
    final (bg, fg) = onIndigo ? (BeelapayColors.mint, BeelapayColors.indigo900) : pairs[name.codeUnits.fold(0, (a, b) => a + b) % pairs.length];
    return CircleAvatar(radius: size / 2, backgroundColor: bg, child: Text(initials, style: TextStyle(color: fg, fontWeight: FontWeight.w800, fontSize: size * .34)));
  }
}

/// One line in a [Panel].
class Line extends StatelessWidget {
  const Line({super.key, this.leading, required this.title, this.note, this.value, this.valueNote, this.valueColor, this.onTap, this.trailing, this.chevron = false});
  final Widget? leading;
  final String title;
  final String? note;
  final String? value;
  final String? valueNote;
  final Color? valueColor;
  final VoidCallback? onTap;
  final Widget? trailing;
  final bool chevron;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Row(
            children: [
              if (leading != null) ...[leading!, const SizedBox(width: 12)],
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: BeelapayColors.ink900, height: 1.3)),
                  if (note != null) Text(note!, style: _soft),
                ]),
              ),
              if (value != null)
                Padding(
                  padding: const EdgeInsets.only(left: 10),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(value!, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: valueColor ?? BeelapayColors.ink900, fontFeatures: const [FontFeature.tabularFigures()])),
                    if (valueNote != null) Text(valueNote!, style: _soft),
                  ]),
                ),
              if (trailing != null) Padding(padding: const EdgeInsets.only(left: 8), child: trailing!),
              if (chevron) const Icon(Icons.chevron_right_rounded, color: BeelapayColors.ink500),
            ],
          ),
        ),
      );
}

class Meter extends StatelessWidget {
  const Meter(this.value, {super.key, this.onIndigo = false, this.height = 9, this.warnAt = 2});
  final double value;
  final bool onIndigo;
  final double height;
  final double warnAt;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(height),
        child: LinearProgressIndicator(
          value: value.clamp(0, 1),
          minHeight: height,
          backgroundColor: onIndigo ? const Color(0xFF52479E) : BeelapayColors.indigo100,
          color: onIndigo ? BeelapayColors.mint : value >= warnAt ? BeelapayColors.warning : indigo,
        ),
      );
}

/// Columns with their value on the tallest and the last one in the accent.
class Columns extends StatelessWidget {
  const Columns({super.key, required this.values, required this.labels, this.height = 130, this.onIndigo = false, this.format});
  final List<double> values;
  final List<String> labels;
  final double height;
  final bool onIndigo;
  final String Function(double)? format;

  @override
  Widget build(BuildContext context) {
    final top = values.reduce(math.max);
    final faint = onIndigo ? const Color(0xFF52479E) : const Color(0xFFCFC9EE);
    final strong = onIndigo ? BeelapayColors.mint : indigo;
    return SizedBox(
      height: height,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (final (i, v) in values.indexed)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 3),
                child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                  if (format != null && i == values.length - 1) FittedBox(child: Text(format!(v), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: onIndigo ? Colors.white : BeelapayColors.ink900))),
                  const SizedBox(height: 3),
                  Container(height: math.max(4, (height - 44) * v / top), decoration: BoxDecoration(color: i == values.length - 1 ? strong : faint, borderRadius: BorderRadius.circular(5))),
                  const SizedBox(height: 5),
                  Text(labels[i], style: TextStyle(fontSize: 11, color: onIndigo ? const Color(0xFFD9D4F7) : BeelapayColors.ink500)),
                ]),
              ),
            ),
        ],
      ),
    );
  }
}

/// A half-circle gauge from 0 to 1.
class Gauge extends StatelessWidget {
  const Gauge({super.key, required this.value, required this.figure, required this.label, this.width = 220});
  final double value;
  final String figure;
  final String label;
  final double width;

  @override
  Widget build(BuildContext context) => SizedBox(
        width: width,
        height: width * .6,
        child: CustomPaint(
          painter: _GaugePainter(value),
          child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
            Text(figure, style: TextStyle(color: Colors.white, fontSize: width * .2, height: 1.05, fontWeight: FontWeight.w800, letterSpacing: -1)),
            Text(label, style: const TextStyle(color: BeelapayColors.mint, fontWeight: FontWeight.w700)),
          ]),
        ),
      );
}

class _GaugePainter extends CustomPainter {
  _GaugePainter(this.value);
  final double value;
  @override
  void paint(Canvas canvas, Size size) {
    final stroke = size.width * .085;
    final rect = Rect.fromLTWH(stroke / 2, stroke / 2, size.width - stroke, size.width - stroke);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(rect, math.pi, math.pi, false, paint..color = const Color(0xFF52479E));
    canvas.drawArc(rect, math.pi, math.pi * value, false, paint..color = BeelapayColors.mint);
  }

  @override
  bool shouldRepaint(_GaugePainter old) => old.value != value;
}

/// A mint or indigo call to action with the logo's mark behind it.
class Banner2 extends StatelessWidget {
  const Banner2({super.key, required this.title, required this.text, this.action, this.onTap, this.dark = false, this.icon});
  final String title;
  final String text;
  final String? action;
  final VoidCallback? onTap;
  final bool dark;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => Material(
        color: dark ? BeelapayColors.indigo900 : BeelapayColors.mint,
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Stack(children: [
            if (icon != null) Positioned(right: -14, bottom: -20, child: Icon(icon, size: 128, color: dark ? const Color(0xFF3A2F86) : const Color(0xFF93DDB7))),
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Padding(padding: EdgeInsets.only(right: icon == null ? 0 : 70), child: Text(title, style: TextStyle(fontSize: 18, height: 1.2, fontWeight: FontWeight.w800, color: dark ? Colors.white : BeelapayColors.indigo900))),
                const SizedBox(height: 4),
                Padding(padding: EdgeInsets.only(right: icon == null ? 0 : 84), child: Text(text, style: TextStyle(height: 1.35, color: dark ? const Color(0xFFD9D4F7) : BeelapayColors.indigo900))),
                if (action != null) ...[const SizedBox(height: 10), Text('$action  ›', style: TextStyle(fontWeight: FontWeight.w800, color: dark ? BeelapayColors.mint : indigo))],
              ]),
            ),
          ]),
        ),
      );
}

/// Round buttons in a row, for the main actions on an indigo top.
class RoundActions extends StatelessWidget {
  const RoundActions(this.items, {super.key});
  final List<(IconData, String, VoidCallback)> items;

  @override
  Widget build(BuildContext context) => Row(
        children: [
          for (final (icon, label, onTap) in items)
            Expanded(
              child: InkWell(
                borderRadius: BorderRadius.circular(14),
                onTap: onTap,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 4),
                  child: Column(children: [
                    CircleAvatar(radius: 24, backgroundColor: BeelapayColors.mint, child: Icon(icon, color: BeelapayColors.indigo900, size: 23)),
                    const SizedBox(height: 6),
                    Text(label, textAlign: TextAlign.center, maxLines: 1, style: const TextStyle(color: Colors.white, fontSize: 12.5, fontWeight: FontWeight.w600)),
                  ]),
                ),
              ),
            ),
        ],
      );
}

/// Pills to pick one of a few.
class Pills extends StatelessWidget {
  const Pills({super.key, required this.items, required this.index, required this.onPick});
  final List<String> items;
  final int index;
  final ValueChanged<int> onPick;

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          for (final (i, item) in items.indexed)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Material(
                color: i == index ? indigo : BeelapayColors.indigo100,
                borderRadius: BorderRadius.circular(99),
                child: InkWell(
                  borderRadius: BorderRadius.circular(99),
                  onTap: () => onPick(i),
                  child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9), child: Text(item, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: i == index ? Colors.white : indigo))),
                ),
              ),
            ),
        ]),
      );
}

void say(BuildContext context, String text) => ScaffoldMessenger.of(context)
  ..hideCurrentSnackBar()
  ..showSnackBar(SnackBar(content: Text(text)));

/// A sheet with a title and free content.
Future<T?> openSheet<T>(BuildContext context, String title, List<Widget> children) => showModalBottomSheet<T>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewInsetsOf(context).bottom),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(title, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800, letterSpacing: -.3)),
            const SizedBox(height: 12),
            ...children,
          ]),
        ),
      ),
    );
