import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../application/payments_providers.dart';

final banksProvider = FutureProvider.autoDispose((ref) => ref.watch(paymentsApiProvider).listBanks());

/// The banks money can be sent to. The list comes from the server, where
/// staff change it, so a new bank needs no app update.
class BankPicker extends ConsumerWidget {
  const BankPicker({super.key, required this.value, required this.onChanged});

  final String? value;
  final ValueChanged<String?> onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) => ref.watch(banksProvider).when(
        loading: () => const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: LinearProgressIndicator()),
        error: (_, __) => TextButton(onPressed: () => ref.invalidate(banksProvider), child: const Text('Could not load the banks. Try again')),
        data: (banks) => DropdownButtonFormField<String>(
          value: banks.any((b) => b['code'] == value) ? value : null,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Bank'),
          items: [for (final b in banks) DropdownMenuItem(value: b['code'] as String, child: Text(b['name'] as String))],
          onChanged: onChanged,
        ),
      );
}
