import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../core/network/network_exception.dart';
import '../application/payments_providers.dart';
import 'bank_picker.dart';

const _beneficiaryTypes = [
  {'value': 'internal', 'label': 'Another BeelaPay user'},
  {'value': 'bank_ssipss', 'label': 'Bank account'},
  {'value': 'mobile_money_momo', 'label': 'Mobile money, MoMo'},
  {'value': 'mobile_money_mgurush', 'label': 'Mobile money, M-Gurush'},
];

/// Screen 13 — Beneficiaries. Full CRUD against the real
/// `/beneficiaries` endpoints (Module M07), split out of the old combined
/// the payments page so it can be reached directly from Send Money.
class BeneficiariesScreen extends ConsumerStatefulWidget {
  const BeneficiariesScreen({super.key});

  @override
  ConsumerState<BeneficiariesScreen> createState() => _BeneficiariesScreenState();
}

class _BeneficiariesScreenState extends ConsumerState<BeneficiariesScreen> {
  List<Map<String, dynamic>> _beneficiaries = [];
  bool _loading = true;
  Object? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await ref.read(paymentsApiProvider).listBeneficiaries();
      if (mounted) setState(() => _beneficiaries = result);
    } catch (error) {
      if (mounted) setState(() => _error = error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _remove(String id) async {
    try {
      await ref.read(paymentsApiProvider).removeBeneficiary(id);
      await _load();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not remove this person.')));
      }
    }
  }

  Future<void> _openAddSheet() async {
    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (context) => _AddBeneficiarySheet(onAdd: (args) async {
        await ref.read(paymentsApiProvider).createBeneficiary(
              type: args.type,
              label: args.label,
              phone: args.phone,
              accountRef: args.accountRef,
              bankCode: args.bankCode,
              currency: args.currency,
            );
      }),
    );
    if (added == true) await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('People I send to')),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: BeelapayColors.indigo700,
        foregroundColor: Colors.white,
        onPressed: _openAddSheet,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Add'),
      ),
      body: _loading
          ? const LoadingView()
          : _error != null
              ? ErrorRetryView(error: _error!, onRetry: _load)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: _beneficiaries.isEmpty
                      ? ListView(
                          children: const [
                            EmptyState(
                              icon: Icons.people_outline_rounded,
                              title: 'Nobody here yet',
                              subtitle: 'Add someone to send money to them quickly next time.',
                            ),
                          ],
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: _beneficiaries.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 10),
                          itemBuilder: (context, index) {
                            final b = _beneficiaries[index];
                            return SectionCard(
                              child: Row(
                                children: [
                                  PersonDot('${b['label'] ?? ''}'),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Text(b['label'] as String? ?? '', style: const TextStyle(fontWeight: FontWeight.w700)),
                                        Text(
                                          _beneficiaryTypes.firstWhere((t) => t['value'] == b['type'], orElse: () => {'label': ''})['label']!,
                                          style: const TextStyle(color: BeelapayColors.ink500, fontSize: 12),
                                        ),
                                      ],
                                    ),
                                  ),
                                  IconButton(
                                    icon: const Icon(Icons.delete_outline_rounded, color: BeelapayColors.danger),
                                    onPressed: () => _remove(b['id'] as String),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                ),
    );
  }
}

class _NewBeneficiaryArgs {
  _NewBeneficiaryArgs(this.type, this.label, this.currency, {this.phone, this.accountRef, this.bankCode});
  final String type;
  final String label;
  final String currency;
  final String? phone;
  final String? accountRef;
  final String? bankCode;
}

class _AddBeneficiarySheet extends StatefulWidget {
  const _AddBeneficiarySheet({required this.onAdd});
  final Future<void> Function(_NewBeneficiaryArgs) onAdd;

  @override
  State<_AddBeneficiarySheet> createState() => _AddBeneficiarySheetState();
}

class _AddBeneficiarySheetState extends State<_AddBeneficiarySheet> {
  String _type = 'internal';
  final _labelController = TextEditingController();
  final _phoneController = TextEditingController();
  final _accountRefController = TextEditingController();
  String? _bankCode;
  final _currencyController = TextEditingController(text: 'SSP');
  bool _saving = false;
  String? _error;

  Future<void> _save() async {
    if (_labelController.text.trim().isEmpty) {
      setState(() => _error = 'Enter their name.');
      return;
    }
    if (_type == 'bank_ssipss' && _bankCode == null) {
      setState(() => _error = 'Choose a bank.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.onAdd(_NewBeneficiaryArgs(
        _type,
        _labelController.text.trim(),
        _currencyController.text.trim().toUpperCase(),
        phone: _type == 'internal' ? _phoneController.text.trim() : null,
        accountRef: _type != 'internal' ? _accountRefController.text.trim() : null,
        bankCode: _type == 'bank_ssipss' ? _bankCode : null,
      ));
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      setState(() => _error = describeNetworkError(error).message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(
        left: 20,
        right: 20,
        top: 20,
        bottom: MediaQuery.of(context).viewInsets.bottom + 20,
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('Add someone', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              value: _type,
              decoration: const InputDecoration(labelText: 'Type'),
              items: _beneficiaryTypes.map((t) => DropdownMenuItem(value: t['value'], child: Text(t['label']!))).toList(),
              onChanged: (value) => setState(() => _type = value ?? _type),
            ),
            TextField(controller: _labelController, decoration: const InputDecoration(labelText: 'Name')),
            if (_type == 'internal')
              TextField(controller: _phoneController, decoration: const InputDecoration(labelText: 'Their phone number'))
            else ...[
              TextField(
                controller: _accountRefController,
                decoration: InputDecoration(
                  labelText: _type == 'bank_ssipss' ? 'Bank account number' : 'Mobile money number',
                ),
              ),
              if (_type == 'bank_ssipss')
                BankPicker(value: _bankCode, onChanged: (code) => setState(() => _bankCode = code)),
            ],
            TextField(controller: _currencyController, decoration: const InputDecoration(labelText: 'Currency')),
            if (_error != null) ...[
              const SizedBox(height: 8),
              Text(_error!, style: const TextStyle(color: BeelapayColors.danger)),
            ],
            const SizedBox(height: 16),
            PrimaryButton(label: 'Save', loading: _saving, onPressed: _save),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }
}
