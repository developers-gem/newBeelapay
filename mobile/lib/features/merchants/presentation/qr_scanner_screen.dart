import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../demo/demo_mode.dart';
import '../application/merchants_providers.dart';

/// Screen 21 — QR scanner. Reads a real camera frame (brief: "Camera and
/// document upload") and resolves it one of two real ways:
///  - a merchant payment-request QR → resolved via `/pay/resolve` and
///    handed to the merchant-payment confirm flow (screen 22);
///  - a `beelapay://wallet/<id>` deep link or a bare wallet ID (as shown
///    on the Receive Money screen) → handed to Send Money as the
///    destination wallet.
/// Never just displays "scanned!" without acting on the real payload.
class QrScannerScreen extends ConsumerStatefulWidget {
  const QrScannerScreen({super.key});

  @override
  ConsumerState<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends ConsumerState<QrScannerScreen> {
  final _controller = MobileScannerController();
  bool _handled = false;
  String? _error;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _onDetect(BarcodeCapture capture) async {
    if (_handled) return;
    final raw = capture.barcodes.firstOrNull?.rawValue;
    if (raw == null || raw.isEmpty) return;
    setState(() => _handled = true);

    try {
      if (raw.startsWith('beelapay://wallet/')) {
        final walletId = raw.replaceFirst('beelapay://wallet/', '');
        if (mounted) context.pushReplacement('/send-money?to=$walletId');
        return;
      }
      if (raw.startsWith('beelapay://pay')) {
        final uri = Uri.parse(raw);
        if (mounted) context.pushReplacement('/merchants/pay?ref=${uri.queryParameters['ref'] ?? ''}');
        return;
      }
      // Try resolving it as a merchant payment-request reference first;
      // fall back to treating it as a plain wallet ID for a peer transfer.
      try {
        await ref.read(merchantsApiProvider).resolvePaymentRequest(reference: raw);
        if (mounted) context.pushReplacement('/merchants/pay?ref=$raw');
      } catch (_) {
        if (mounted) context.pushReplacement('/send-money?to=$raw');
      }
    } catch (_) {
      setState(() {
        _error = "That code couldn't be read. Try again.";
        _handled = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: const Text('Scan to pay'),
        actions: [
          IconButton(icon: const Icon(Icons.flash_on_rounded), onPressed: () => _controller.toggleTorch()),
        ],
      ),
      body: Stack(
        fit: StackFit.expand,
        children: [
          if (demoMode) const ColoredBox(color: BeelapayColors.indigo950) else MobileScanner(controller: _controller, onDetect: _onDetect),
          Center(
            child: Container(
              width: 240,
              height: 240,
              decoration: BoxDecoration(
                border: Border.all(color: Colors.white.withValues(alpha: 0.8), width: 2),
                borderRadius: BorderRadius.circular(BeelapayRadii.lg),
              ),
            ),
          ),
          if (demoMode)
            Center(child: QrImageView(data: 'beelapay://pay?ref=KONYO-0182', size: 176, eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: Colors.white), dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: Colors.white))),
          if (demoMode)
            Positioned(
              left: 24,
              right: 24,
              bottom: 36,
              child: Column(children: [
                const Text('The camera opens here on a real phone.', style: TextStyle(color: Colors.white)),
                const SizedBox(height: 12),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: BeelapayColors.mint, foregroundColor: BeelapayColors.indigo900, minimumSize: const Size.fromHeight(52)),
                  onPressed: () => context.pushReplacement('/merchants/pay?ref=KONYO-0182'),
                  child: const Text('Scan the sample shop code'),
                ),
                TextButton(onPressed: () => context.pushReplacement('/receive-money'), child: const Text('Show my own code', style: TextStyle(color: Colors.white))),
              ]),
            ),
          if (_error != null)
            Positioned(
              bottom: 40,
              left: 24,
              right: 24,
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: Colors.black87, borderRadius: BorderRadius.circular(BeelapayRadii.md)),
                child: Text(_error!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white)),
              ),
            ),
        ],
      ),
    );
  }
}

extension _FirstOrNull<T> on List<T> {
  T? get firstOrNull => isEmpty ? null : first;
}
