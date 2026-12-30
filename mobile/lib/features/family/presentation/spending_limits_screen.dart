import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/network/network_exception.dart';
import '../../../core/utils/money_format.dart';
import '../application/family_providers.dart';

/// Screen 19 — Spending limits. A dedicated editor for the
/// `dailyLimitMinor`/`monthlyLimitMinor` fields `FamilyApi.updateMember`
/// already supports (Module M03) but which had no screen of their own —
/// closing a real gap rather than duplicating Family accounts/Attached
/// user management (screens 17-18), which this is reached from.
class SpendingLimitsScreen extends ConsumerStatefulWidget {
  const SpendingLimitsScreen({
    super.key,
    required this.familyId,
    required this.userId,
    required this.memberLabel,
    this.currentDailyLimitMinor,
    this.currentMonthlyLimitMinor,
    this.currency = 'SSP',
  });

  final String familyId;
  final String userId;
  final String memberLabel;
  final String? currentDailyLimitMinor;
  final String? currentMonthlyLimitMinor;
  final String currency;

  @override
  ConsumerState<SpendingLimitsScreen> createState() => _SpendingLimitsScreenState();
}

class _SpendingLimitsScreenState extends ConsumerState<SpendingLimitsScreen> {
  late final _dailyController = TextEditingController(
    text: widget.currentDailyLimitMinor != null ? minorToDisplay(widget.currentDailyLimitMinor) : '',
  );
  late final _monthlyController = TextEditingController(
    text: widget.currentMonthlyLimitMinor != null ? minorToDisplay(widget.currentMonthlyLimitMinor) : '',
  );
  bool _saving = false;
  String? _error;
  bool _saved = false;

  @override
  void dispose() {
    _dailyController.dispose();
    _monthlyController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
      _saved = false;
    });
    try {
      final daily = double.tryParse(_dailyController.text);
      final monthly = double.tryParse(_monthlyController.text);
      await ref.read(familyApiProvider).updateMember(
            widget.familyId,
            widget.userId,
            dailyLimitMinor: daily == null ? null : {widget.currency: (daily * 100).round().toString()},
            monthlyLimitMinor: monthly == null ? null : {widget.currency: (monthly * 100).round().toString()},
          );
      if (mounted) setState(() => _saved = true);
    } catch (error) {
      setState(() => _error = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('Limits for ${widget.memberLabel}')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'How much can they spend from the family wallet? Leave a box empty for no limit.',
                style: TextStyle(color: BeelapayColors.ink500),
              ),
              const SizedBox(height: 24),
              TextField(
                controller: _dailyController,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: 'Daily limit (${widget.currency})'),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: _monthlyController,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: 'Monthly limit (${widget.currency})'),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(_error!, style: const TextStyle(color: BeelapayColors.danger)),
              ],
              if (_saved) ...[
                const SizedBox(height: 12),
                const Text('Limits updated.', style: TextStyle(color: BeelapayColors.success)),
              ],
              const SizedBox(height: 24),
              PrimaryButton(label: 'Save limits', loading: _saving, onPressed: _save),
            ],
          ),
        ),
      ),
    );
  }
}
