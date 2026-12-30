import 'package:flutter/material.dart';

const _white = Color(0xFFFFFFFF);
const _indigo = Color(0xFF30257F);

/// The brand indigo and its shades; no other colour is used on a card.
const _styles = {
  'anaya': (label: 'Anaya', ground: Color(0xFFEEECF9), ink: _indigo, chip: Color(0xFFC3BCE6), sample: 'ANAYA DENG'),
  'personal': (label: 'Personal', ground: _indigo, ink: _white, chip: Color(0xFFD5D1EC), sample: 'NYANDENG DENG'),
  'entrepreneurs': (label: 'Entrepreneurs', ground: Color(0xFF1B1740), ink: _white, chip: Color(0xFFD5D1EC), sample: 'NYANDENG DENG'),
  'family': (label: 'Family', ground: Color(0xFF5D52B1), ink: _white, chip: Color(0xFFD5D1EC), sample: 'ACHOL DENG'),
};

/// The front of a BeelaPay Card. Mirrors packages/shared/src/BankCard.jsx,
/// on the same 856 × 540 grid. Shows a sample name when [holder] is null.
class BankCardView extends StatelessWidget {
  const BankCardView({super.key, required this.type, this.holder, this.businessName, this.last4});

  final String type;
  final String? holder;
  final String? businessName;
  final String? last4;

  @override
  Widget build(BuildContext context) {
    final style = _styles[type] ?? _styles['personal']!;
    final onDark = style.ink == _white;
    TextStyle text(double size) => TextStyle(color: style.ink, fontSize: size, fontWeight: FontWeight.w600, height: 1.2);

    return Semantics(
      label: 'BeelaPay ${style.label} Card${last4 == null ? '' : ', ending $last4'}',
      excludeSemantics: true,
      child: FittedBox(
        child: ClipRRect(
          borderRadius: BorderRadius.circular(32),
          child: Container(
            width: 856,
            height: 540,
            color: style.ground,
            child: MediaQuery.withNoTextScaling(
              child: Stack(
                children: [
                  Positioned(
                    left: 330,
                    top: -150,
                    width: 720,
                    height: 840,
                    child: Opacity(
                      opacity: onDark ? 0.17 : 0.14,
                      child: Image.asset(onDark ? 'assets/card-mark-white.png' : 'assets/card-mark.png', fit: BoxFit.fill),
                    ),
                  ),
                  Positioned(
                    left: 54,
                    top: 44,
                    width: 265,
                    height: 80,
                    child: Image.asset(onDark ? 'assets/logo-white.png' : 'assets/logo.png', fit: BoxFit.contain),
                  ),
                  Positioned(right: 48, top: 56, child: Text(style.label, style: text(27))),
                  Positioned(left: 58, top: 214, width: 118, height: 94, child: CustomPaint(painter: _ChipPainter(style.chip))),
                  Positioned(left: 196, top: 214, width: 60, height: 94, child: CustomPaint(painter: _WavesPainter(style.ink))),
                  Positioned(
                    left: 58,
                    right: 48,
                    bottom: 44,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              // A long name is shrunk to fit rather than cut off.
                              FittedBox(fit: BoxFit.scaleDown, child: Text((holder ?? style.sample).toUpperCase(), style: text(30))),
                              if (businessName != null)
                                FittedBox(fit: BoxFit.scaleDown, child: Text(businessName!.toUpperCase(), style: text(24))),
                            ],
                          ),
                        ),
                        if (last4 != null) ...[const SizedBox(width: 24), Text('•••• $last4', style: text(34))],
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ChipPainter extends CustomPainter {
  const _ChipPainter(this.fill);
  final Color fill;

  @override
  void paint(Canvas canvas, Size size) {
    final line = Paint()
      ..color = const Color(0xFF5D52B1)
      ..strokeWidth = 3;
    canvas.drawRRect(RRect.fromRectAndRadius(Offset.zero & size, const Radius.circular(16)), Paint()..color = fill);
    for (final (x1, y1, x2, y2) in const [
      (0.0, 31.0, 38.0, 31.0),
      (0.0, 63.0, 38.0, 63.0),
      (80.0, 31.0, 118.0, 31.0),
      (80.0, 63.0, 118.0, 63.0),
      (38.0, 0.0, 38.0, 94.0),
      (80.0, 0.0, 80.0, 94.0),
      (38.0, 47.0, 80.0, 47.0),
    ]) {
      canvas.drawLine(Offset(x1, y1), Offset(x2, y2), line);
    }
  }

  @override
  bool shouldRepaint(_ChipPainter old) => old.fill != fill;
}

/// The contactless mark.
class _WavesPainter extends CustomPainter {
  const _WavesPainter(this.ink);
  final Color ink;

  @override
  void paint(Canvas canvas, Size size) {
    final line = Paint()
      ..color = ink
      ..style = PaintingStyle.stroke
      ..strokeWidth = 7
      ..strokeCap = StrokeCap.round;
    for (final (x, half, radius) in const [(0.0, 14.0, 28.0), (16.0, 27.0, 54.0), (32.0, 40.0, 80.0)]) {
      canvas.drawPath(Path()..moveTo(x, 48 - half)..arcToPoint(Offset(x, 48 + half), radius: Radius.circular(radius)), line);
    }
  }

  @override
  bool shouldRepaint(_WavesPainter old) => old.ink != ink;
}
