import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../demo/demo_mode.dart';
import '../../../demo/demo_store.dart';
import '../../auth/application/auth_providers.dart';
import '../application/family_providers.dart';

const _sharedWalletPermissions = [('view', 'See the wallet'), ('initiate_transaction', 'Send and pay'), ('approve_transaction', 'Approve payments')];

/// Family & relationship management (Module M03). Mirrors
/// web/client/src/features/family/FamilyPage.jsx — the master account holder
/// manages permitted shared-wallet activity without gaining access to a
/// private attached-account wallet (enforced server-side; this screen only
/// ever reads/writes the shared wallet and member permissions).
class FamilyScreen extends ConsumerStatefulWidget {
  const FamilyScreen({super.key});

  @override
  ConsumerState<FamilyScreen> createState() => _FamilyScreenState();
}

class _FamilyScreenState extends ConsumerState<FamilyScreen> {
  Map<String, dynamic>? _family;
  Map<String, dynamic>? _myMembership;
  List<Map<String, dynamic>> _members = [];
  bool _loading = true;
  String? _message;
  String? _devToken;

  final _familyNameController = TextEditingController();
  final _invitationTokenController = TextEditingController();
  final _invitePhoneController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _familyNameController.dispose();
    _invitationTokenController.dispose();
    _invitePhoneController.dispose();
    super.dispose();
  }

  String get _myUserId => (ref.read(authControllerProvider).profile?['id'] as String?) ?? '';

  bool get _isMaster => _myMembership?['role'] == 'master';

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final result = await ref.read(familyApiProvider).myFamily();
      if (result == null) {
        if (mounted) setState(() {
          _family = null;
          _myMembership = null;
          _members = [];
        });
      } else {
        final family = result['family'] as Map<String, dynamic>;
        final members = await ref.read(familyApiProvider).listMembers(family['id'] as String);
        if (mounted) setState(() {
          _family = family;
          _myMembership = result['myMembership'] as Map<String, dynamic>;
          _members = members;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _message = 'Could not load your family.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _createFamily() async {
    try {
      await ref.read(familyApiProvider).createFamily(name: _familyNameController.text);
      _familyNameController.clear();
      await _load();
    } catch (_) {
      setState(() => _message = 'Could not create a family (you may already belong to one).');
    }
  }

  Future<void> _acceptInvitation() async {
    try {
      await ref.read(familyApiProvider).acceptInvitation(token: _invitationTokenController.text.trim());
      _invitationTokenController.clear();
      await _load();
    } catch (_) {
      setState(() => _message = 'That invitation token is invalid, expired, or already used.');
    }
  }

  Future<void> _invite() async {
    try {
      final result = await ref
          .read(familyApiProvider)
          .createInvitation(_family!['id'] as String, phone: _invitePhoneController.text.trim());
      _invitePhoneController.clear();
      setState(() => _devToken = result['devToken'] as String?);
    } catch (_) {
      setState(() => _message = 'Could not send that invitation.');
    }
  }

  Future<void> _togglePermission(Map<String, dynamic> member, String permission) async {
    final current = List<String>.from(member['sharedWalletPermissions'] as List? ?? []);
    final updated = current.contains(permission)
        ? (current..remove(permission))
        : (current..add(permission));
    try {
      await ref
          .read(familyApiProvider)
          .updateMember(_family!['id'] as String, member['userId'] as String, sharedWalletPermissions: updated);
      await _load();
    } catch (_) {
      setState(() => _message = 'Could not update permissions.');
    }
  }

  Future<void> _toggleSuspend(Map<String, dynamic> member) async {
    final newStatus = member['status'] == 'suspended' ? 'active' : 'suspended';
    try {
      await ref.read(familyApiProvider).updateMember(_family!['id'] as String, member['userId'] as String, status: newStatus);
      await _load();
    } catch (_) {
      setState(() => _message = 'Could not update this member.');
    }
  }

  Future<void> _askInvite() => openSheet<void>(context, 'Add someone', [
        const Text('They get a message and join from their own phone. You choose what they can do.', style: TextStyle(height: 1.4)),
        const SizedBox(height: 14),
        TextField(controller: _invitePhoneController, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone number', hintText: '+211…')),
        const SizedBox(height: 16),
        Builder(
          builder: (sheet) => PrimaryButton(
            label: 'Send invitation',
            onPressed: () {
              Navigator.pop(sheet);
              _invite();
            },
          ),
        ),
      ]);

  Future<void> _openMember(Map<String, dynamic> member) => openSheet<void>(context, _nameOf(member), [
        StatefulBuilder(
          builder: (sheet, redraw) => Panel(children: [
            for (final (permission, label) in _sharedWalletPermissions)
              Line(
                title: label,
                trailing: Switch(
                  value: (member['sharedWalletPermissions'] as List? ?? []).contains(permission),
                  activeTrackColor: indigo,
                  onChanged: (_) async {
                    await _togglePermission(member, permission);
                    final fresh = _members.where((m) => m['userId'] == member['userId']).firstOrNull;
                    if (fresh != null) member = fresh;
                    if (sheet.mounted) redraw(() {});
                  },
                ),
              ),
            Line(
              title: 'Spending limits',
              chevron: true,
              onTap: () {
                Navigator.pop(sheet);
                context.push(
                  '/family/${_family!['id']}/members/${member['userId']}/limits',
                  extra: {
                    'memberLabel': _nameOf(member),
                    'dailyLimitMinor': (member['dailyLimitMinor'] as Map?)?['SSP'] as String?,
                    'monthlyLimitMinor': (member['monthlyLimitMinor'] as Map?)?['SSP'] as String?,
                  },
                ).then((_) => _load());
              },
            ),
            Line(
              title: member['status'] == 'suspended' ? 'Let them spend again' : 'Pause this person',
              note: member['status'] == 'suspended' ? null : 'They cannot use the family wallet until you turn it back on',
              onTap: () {
                Navigator.pop(sheet);
                _toggleSuspend(member);
              },
            ),
          ]),
        ),
      ]);

  /// The server sends no names for members yet, so the live app says what it knows.
  String _nameOf(Map<String, dynamic> m) => m['name'] as String? ?? (m['userId'] == _myUserId ? 'You' : m['role'] == 'master' ? 'Account holder' : 'Family member');

  @override
  Widget build(BuildContext context) {
    if (_loading && _family == null) return Scaffold(appBar: AppBar(title: const Text('Family')), body: const LoadingView());
    final wallet = _family?['sharedWalletId'];
    return HeroPage(
      title: _family == null ? 'Family' : '${_family!['name'] ?? 'Family'}',
      actions: [if (_isMaster) IconButton(tooltip: 'Add someone', onPressed: _askInvite, icon: const Icon(Icons.person_add_alt_rounded))],
      hero: _family == null
          ? null
          : Column(children: [
              if (demoMode)
                HeroFigure(label: 'Family wallet', figure: money(ref.watch(demoStoreProvider).balances['w-fam']!), note: '${_members.length} people share it', trailing: Row(children: [for (final m in _members.take(3)) Align(widthFactor: .7, child: PersonDot(_nameOf(m), size: 40, onIndigo: true))]))
              else
                HeroFigure(label: _isMaster ? 'You look after this family' : 'You are a member', figure: '${_members.length} people'),
              if (wallet != null) ...[
                const SizedBox(height: 16),
                RoundActions([
                  (Icons.account_balance_wallet_outlined, 'Wallet', () => context.push('/wallet/$wallet')),
                  (Icons.add_rounded, 'Add money', () => context.push('/add-money?walletId=$wallet')),
                  (Icons.north_east_rounded, 'Send', () => context.push('/send-money?from=$wallet')),
                  if (demoMode) (Icons.grid_view_rounded, 'Hub', () => context.push('/more/familyhub')),
                ]),
              ],
            ]),
      children: [
        if (_message != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: Text(_message!, style: const TextStyle(color: BeelapayColors.danger, fontWeight: FontWeight.w600))),
        if (_family == null) ...[
          const Glyph(Icons.family_restroom_rounded, size: 84),
          const SizedBox(height: 14),
          const Text('One wallet for the whole family. Everyone sees what you allow, and your own wallet stays private.', textAlign: TextAlign.center, style: TextStyle(height: 1.45, fontSize: 15)),
          const Heading('Start a family'),
          TextField(controller: _familyNameController, decoration: const InputDecoration(labelText: 'Family name')),
          const SizedBox(height: 10),
          PrimaryButton(label: 'Create family', onPressed: _createFamily),
          const Heading('Have an invitation?'),
          TextField(controller: _invitationTokenController, decoration: const InputDecoration(labelText: 'Invitation code')),
          const SizedBox(height: 10),
          OutlinedButton(onPressed: _acceptInvitation, child: const Text('Join family')),
        ] else ...[
          if (_devToken != null) ...[
            Panel(color: BeelapayColors.mint, padding: const EdgeInsets.all(16), children: [SelectableText('Invitation sent. Their code is $_devToken', style: const TextStyle(fontWeight: FontWeight.w700, color: BeelapayColors.indigo900))]),
            const SizedBox(height: 8),
          ],
          const Heading('People', top: 0),
          Panel(children: [
            for (final m in _members)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Column(children: [
                  Line(
                    leading: PersonDot(_nameOf(m)),
                    title: _nameOf(m),
                    note: m['status'] == 'suspended' ? 'Paused' : m['relation'] as String? ?? (m['role'] == 'master' ? 'Looks after the wallet' : 'Member'),
                    chevron: _isMaster && m['role'] != 'master',
                    onTap: _isMaster && m['role'] != 'master' ? () => _openMember(m) : null,
                  ),
                  if (m['spentMinor'] is int && m['role'] != 'master')
                    Padding(
                      padding: const EdgeInsets.only(left: 56, bottom: 12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Meter((m['spentMinor'] as int) / int.parse('${(m['monthlyLimitMinor'] as Map)['SSP'] ?? 1}'), warnAt: .75),
                        const SizedBox(height: 5),
                        Text('${groupedMinor(m['spentMinor'] as int, decimals: false)} of ${money(int.parse('${(m['monthlyLimitMinor'] as Map)['SSP'] ?? 0}'))} this month', style: const TextStyle(fontSize: 13, color: BeelapayColors.ink500)),
                      ]),
                    ),
                ]),
              ),
          ]),
          if (demoMode) ...[
            const SizedBox(height: 18),
            Banner2(icon: Icons.sports_soccer_rounded, title: 'Garang asks for 6,000 SSP', text: 'For football boots. You decide.', action: 'Answer in the family hub', onTap: () => context.push('/more/familyhub')),
          ],
        ],
      ],
    );
  }
}
