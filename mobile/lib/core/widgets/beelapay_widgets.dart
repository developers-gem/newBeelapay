import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../network/connectivity_service.dart';
import '../network/network_exception.dart';
import '../theme/beelapay_theme.dart';

/// Shared, premium-feeling building blocks used across every screen so the
/// app reads as one consistent, designed product rather than a pile of
/// ad-hoc screens. Kept in one file deliberately — this is the app's small
/// design-system layer, analogous to web/client/src/components.

class PrimaryButton extends StatelessWidget {
  const PrimaryButton({super.key, required this.label, this.onPressed, this.loading = false, this.icon});

  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return ElevatedButton(
      onPressed: loading ? null : onPressed,
      child: loading
          ? const SizedBox(
              height: 22,
              width: 22,
              child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white),
            )
          : Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (icon != null) ...[Icon(icon, size: 20), const SizedBox(width: 8)],
                Text(label),
              ],
            ),
    );
  }
}

class SectionCard extends StatelessWidget {
  const SectionCard({super.key, required this.child, this.padding = const EdgeInsets.all(18), this.onTap});

  final Widget child;
  final EdgeInsets padding;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final content = Padding(padding: padding, child: child);
    return Card(
      child: onTap == null
          ? content
          : InkWell(borderRadius: BorderRadius.circular(BeelapayRadii.md), onTap: onTap, child: content),
    );
  }
}

class StatusChip extends StatelessWidget {
  const StatusChip({super.key, required this.label, this.tone = StatusTone.neutral});

  final String label;
  final StatusTone tone;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (tone) {
      StatusTone.success => (BeelapayColors.mint100, BeelapayColors.mintInk),
      StatusTone.warning => (const Color(0xFFFEF3C7), const Color(0xFF92400E)),
      StatusTone.danger => (const Color(0xFFFEE2E2), BeelapayColors.danger),
      StatusTone.info => (const Color(0xFFDBEAFE), BeelapayColors.info),
      StatusTone.neutral => (BeelapayColors.ink100, BeelapayColors.ink700),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(BeelapayRadii.pill)),
      child: Text(label, style: TextStyle(color: fg, fontWeight: FontWeight.w700, fontSize: 12)),
    );
  }
}

enum StatusTone { neutral, success, warning, danger, info }

/// Maps a backend status string (payment/KYC/merchant/wallet) to a tone —
/// a single shared mapping so "settled"/"approved"/"active" always look
/// the same shade of green everywhere, and "failed"/"rejected"/"frozen"
/// always the same red.
StatusTone toneForStatus(String status) {
  const success = {'settled', 'approved', 'active', 'completed', 'matched', 'paid', 'resolved'};
  const warning = {'pending', 'processing', 'under_review', 'submitted', 'pending_approval', 'additional_info_required'};
  const danger = {'failed', 'rejected', 'frozen', 'reversed', 'suspended', 'closed', 'expired', 'cancelled', 'not_submitted'};
  final normalized = status.toLowerCase();
  if (success.contains(normalized)) return StatusTone.success;
  if (warning.contains(normalized)) return StatusTone.warning;
  if (danger.contains(normalized)) return StatusTone.danger;
  return StatusTone.info;
}

class LoadingView extends StatelessWidget {
  const LoadingView({super.key, this.message});
  final String? message;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const CircularProgressIndicator(),
          if (message != null) ...[const SizedBox(height: 12), Text(message!, style: const TextStyle(color: BeelapayColors.ink500))],
        ],
      ),
    );
  }
}

class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, this.subtitle, this.action});
  final IconData icon;
  final String title;
  final String? subtitle;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 48, color: BeelapayColors.ink300),
            const SizedBox(height: 16),
            Text(title, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleMedium),
            if (subtitle != null) ...[
              const SizedBox(height: 6),
              Text(subtitle!, textAlign: TextAlign.center, style: const TextStyle(color: BeelapayColors.ink500)),
            ],
            if (action != null) ...[const SizedBox(height: 16), action!],
          ],
        ),
      ),
    );
  }
}

/// A full-bleed error view driven by a [NetworkFailure] — brief: "Handle
/// slow internet, unstable network, request timeout, API unavailable,
/// session expiration" all need a legible on-screen state with a way to
/// recover, never a silent failure or a raw stack trace.
class ErrorRetryView extends StatelessWidget {
  const ErrorRetryView({super.key, required this.error, this.onRetry});
  final Object error;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final failure = describeNetworkError(error);
    final icon = switch (failure.kind) {
      NetworkFailureKind.offline => Icons.wifi_off_rounded,
      NetworkFailureKind.timeout => Icons.hourglass_bottom_rounded,
      NetworkFailureKind.serverUnavailable => Icons.cloud_off_rounded,
      NetworkFailureKind.sessionExpired => Icons.lock_clock_rounded,
      _ => Icons.error_outline_rounded,
    };
    return EmptyState(
      icon: icon,
      title: failure.message,
      action: onRetry == null ? null : PrimaryButton(label: 'Try again', onPressed: onRetry, icon: Icons.refresh_rounded),
    );
  }
}

/// A thin, dismiss-free banner shown app-wide whenever the device has no
/// connectivity at all — distinct from (and simpler than) the per-screen
/// [ErrorRetryView], which handles a specific failed request.
class ConnectivityBanner extends ConsumerWidget {
  const ConnectivityBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final online = ref.watch(isOnlineProvider);
    if (online) return const SizedBox.shrink();
    return Container(
      width: double.infinity,
      color: BeelapayColors.danger,
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: const Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(Icons.wifi_off_rounded, color: Colors.white, size: 16),
          SizedBox(width: 8),
          Text('No internet connection', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 13)),
        ],
      ),
    );
  }
}

/// A shimmering placeholder box (redesign pass: "skeleton loaders").
/// Self-contained animation — owns and disposes its own controller, so it
/// can be dropped into any screen's loading branch with no extra wiring.
class SkeletonBox extends StatefulWidget {
  const SkeletonBox({super.key, this.width, this.height = 14, this.borderRadius = 6});

  final double? width;
  final double height;
  final double borderRadius;

  @override
  State<SkeletonBox> createState() => _SkeletonBoxState();
}

class _SkeletonBoxState extends State<SkeletonBox> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100))..repeat(reverse: true);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final opacity = 0.35 + (_controller.value * 0.35);
        return Container(
          width: widget.width,
          height: widget.height,
          decoration: BoxDecoration(
            color: BeelapayColors.surface200.withOpacity(opacity),
            borderRadius: BorderRadius.circular(widget.borderRadius),
          ),
        );
      },
    );
  }
}

/// A [SectionCard]-shaped skeleton row, standing in for one list item
/// (a wallet, a transaction) while its data loads.
class SkeletonListCard extends StatelessWidget {
  const SkeletonListCard({super.key});

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      child: Row(
        children: const [
          Expanded(child: SkeletonBox(height: 16)),
          SizedBox(width: 12),
          SkeletonBox(width: 56, height: 16),
        ],
      ),
    );
  }
}

/// A column of [count] [SkeletonListCard]s with consistent spacing — the
/// drop-in replacement for a bare [LoadingView] on any data-dense list
/// screen (wallets, transactions, family members, merchant transactions).
class SkeletonCardList extends StatelessWidget {
  const SkeletonCardList({super.key, this.count = 3});

  final int count;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        for (var i = 0; i < count; i++) ...[
          const SkeletonListCard(),
          if (i != count - 1) const SizedBox(height: 12),
        ],
      ],
    );
  }
}

/// A premium gradient wallet card (redesign brief: "Premium wallet
/// cards"), the mobile counterpart of the web app's WalletCard component.
/// Purely presentational — callers pass already-formatted display values;
/// no balance math happens here.
class WalletGradientCard extends StatelessWidget {
  const WalletGradientCard({
    super.key,
    required this.currencyLabel,
    required this.amountDisplay,
    required this.currency,
    this.subtitle,
    this.statusLabel,
    this.statusTone = StatusTone.success,
    this.gradient,
    this.onTap,
  });

  final String currencyLabel;
  final String amountDisplay;
  final String currency;
  final String? subtitle;
  final String? statusLabel;
  final StatusTone statusTone;
  final LinearGradient? gradient;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final resolvedGradient = gradient ?? BeelapayGradients.hero;
    final card = Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(gradient: resolvedGradient, borderRadius: BorderRadius.circular(BeelapayRadii.lg)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(currencyLabel, style: const TextStyle(color: Colors.white70, fontSize: 13, fontWeight: FontWeight.w600)),
              if (statusLabel != null) StatusChip(label: statusLabel!, tone: statusTone),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            '$amountDisplay $currency',
            style: const TextStyle(
              color: Colors.white,
              fontSize: 28,
              fontWeight: FontWeight.w800,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
          if (subtitle != null) ...[
            const SizedBox(height: 6),
            Text(subtitle!, style: const TextStyle(color: Colors.white54, fontSize: 12)),
          ],
        ],
      ),
    );
    if (onTap == null) return card;
    return InkWell(borderRadius: BorderRadius.circular(BeelapayRadii.lg), onTap: onTap, child: card);
  }
}

/// Rotates between the app's two signature gradients so a customer with
/// several wallets can tell their cards apart at a glance — mirrors the
/// web WalletCard's `hashIndex` gradient rotation. Never used to encode
/// status; status is always the explicit [StatusChip] on the card.
LinearGradient walletGradientForIndex(int index) {
  const gradients = [BeelapayGradients.hero, BeelapayGradients.bright];
  return gradients[index % gradients.length];
}

/// Full-screen-within-card confirmation state (redesign brief:
/// "confirmation screens") — the mobile counterpart of the web app's
/// SuccessState, shown once a financial action has actually settled.
class SuccessView extends StatelessWidget {
  const SuccessView({
    super.key,
    required this.title,
    this.description,
    this.details,
    this.primaryAction,
    this.secondaryAction,
  });

  final String title;
  final String? description;
  final Widget? details;
  final Widget? primaryAction;
  final Widget? secondaryAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 64,
              height: 64,
              decoration: const BoxDecoration(color: BeelapayColors.mint100, shape: BoxShape.circle),
              child: const Icon(Icons.check_rounded, color: BeelapayColors.mintInk, size: 32),
            ),
            const SizedBox(height: 16),
            Text(title, textAlign: TextAlign.center, style: Theme.of(context).textTheme.titleLarge),
            if (description != null) ...[
              const SizedBox(height: 8),
              Text(description!, textAlign: TextAlign.center, style: const TextStyle(color: BeelapayColors.ink500)),
            ],
            if (details != null) ...[const SizedBox(height: 16), details!],
            if (primaryAction != null) ...[
              const SizedBox(height: 20),
              SizedBox(width: double.infinity, child: primaryAction),
            ],
            if (secondaryAction != null) ...[const SizedBox(height: 8), secondaryAction!],
          ],
        ),
      ),
    );
  }
}

/// A money amount rendered with tabular figures so columns of amounts
/// align — used on every balance/transaction screen.
class AmountText extends StatelessWidget {
  const AmountText(this.amount, {super.key, required this.currency, this.style, this.negative = false});

  final String amount;
  final String currency;
  final TextStyle? style;
  final bool negative;

  @override
  Widget build(BuildContext context) {
    final base = style ?? Theme.of(context).textTheme.headlineSmall;
    return Text(
      '${negative ? '-' : ''}$amount $currency',
      style: base?.copyWith(fontWeight: FontWeight.w800, fontFeatures: const [FontFeature.tabularFigures()]),
    );
  }
}
