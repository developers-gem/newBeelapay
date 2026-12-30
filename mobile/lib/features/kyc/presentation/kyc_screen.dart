import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../core/theme/beelapay_theme.dart';
import '../../../core/widgets/beelapay_widgets.dart';
import '../../../core/widgets/kit.dart';
import '../../../demo/demo_mode.dart';
import '../../auth/application/auth_providers.dart';

const _docTypes = {
  'national_id': 'National ID',
  'passport': 'Passport',
  'drivers_license': "Driver's license",
  'proof_of_address': 'Proof of address',
  'selfie': 'Selfie',
};

/// Identity verification (KYC) — document upload, submission and status
/// (brief item 14; M02). Mirrors web/client/src/features/kyc/KycPage.jsx.
class KycScreen extends ConsumerStatefulWidget {
  const KycScreen({super.key});

  @override
  ConsumerState<KycScreen> createState() => _KycScreenState();
}

class _KycScreenState extends ConsumerState<KycScreen> {
  String _docType = 'national_id';
  List<dynamic> _documents = [];
  final Set<String> _selectedIds = {};
  Map<String, dynamic>? _status;
  bool _loading = true;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final api = ref.read(authApiProvider);
      final documents = await api.listKycDocuments();
      final status = await api.kycStatus();
      if (mounted) setState(() {
        _documents = documents;
        _status = status;
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickAndUpload() async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(source: ImageSource.gallery);
    if (picked == null) return;

    try {
      await ref.read(authApiProvider).uploadKycDocument(
            docType: _docType,
            filePath: picked.path,
            filename: picked.name,
          );
      setState(() => _message = 'Document uploaded.');
      await _load();
    } catch (_) {
      setState(() => _message = 'Upload failed.');
    }
  }

  Future<void> _submit() async {
    if (_selectedIds.isEmpty) return;
    try {
      final status = await ref.read(authApiProvider).submitKyc(_selectedIds.toList());
      setState(() {
        _status = status;
        _selectedIds.clear();
        _message = null;
      });
    } catch (_) {
      setState(() => _message = 'Submission failed.');
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = _status?['status'] as String? ?? 'not_submitted';
    final (title, note) = switch (status) {
      'approved' => ('You are verified', 'You have the full limits, cards and Anaya.'),
      'submitted' || 'under_review' => ('We are checking your documents', 'This usually takes one working day.'),
      'rejected' => ('We could not verify you', 'Read the note below and try again.'),
      'additional_info_required' => ('We need one more thing', 'Read the note below.'),
      _ => ('Verify your identity', 'Take a photo of your ID and one of your face.'),
    };
    return HeroPage(
      title: 'Identity',
      hero: _loading
          ? null
          : Row(children: [
              CircleAvatar(radius: 30, backgroundColor: BeelapayColors.mint, child: Icon(status == 'approved' ? Icons.verified_rounded : Icons.badge_outlined, size: 32, color: BeelapayColors.indigo900)),
              const SizedBox(width: 16),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800)), const SizedBox(height: 2), Text(note, style: const TextStyle(height: 1.4))])),
            ]),
      children: [
        if (_status?['reviewerNotes'] != null) ...[Panel(color: BeelapayColors.mint100, children: [Line(title: 'Note from our team', note: '${_status!['reviewerNotes']}')]), const SizedBox(height: 8)],
        if (status == 'approved' && demoMode) ...[
          const Heading('Your limits', top: 0),
          const Panel(children: [Line(title: 'Send in a day', value: '500,000 SSP'), Line(title: 'Keep in your wallet', value: '5,000,000 SSP'), Line(title: 'Send abroad in a month', value: '1,000 USD')]),
        ],
        Heading('Your documents', top: status == 'approved' ? 26 : 0),
        Panel(children: [
          if (_documents.isEmpty) const Line(title: 'None yet', note: 'Add your ID below'),
          for (final doc in _documents)
            Line(
              leading: const Glyph(Icons.badge_outlined, size: 44),
              title: '${_docTypes[doc['docType']] ?? doc['docType']}',
              note: '${doc['originalFilename'] ?? ''}',
              trailing: status == 'approved'
                  ? const Icon(Icons.check_circle_rounded, color: BeelapayColors.mintInk)
                  : Checkbox(value: _selectedIds.contains(doc['id']), onChanged: (on) => setState(() => on == true ? _selectedIds.add(doc['id'] as String) : _selectedIds.remove(doc['id']))),
            ),
        ]),
        if (status != 'approved') ...[
          const SizedBox(height: 12),
          PrimaryButton(label: 'Send for checking', onPressed: _selectedIds.isEmpty ? null : _submit),
        ],
        const Heading('Add a document'),
        DropdownButtonFormField<String>(
          value: _docType,
          decoration: const InputDecoration(labelText: 'Type'),
          items: [for (final e in _docTypes.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
          onChanged: (value) => setState(() => _docType = value ?? _docType),
        ),
        const SizedBox(height: 10),
        OutlinedButton.icon(onPressed: _pickAndUpload, icon: const Icon(Icons.add_a_photo_outlined), label: const Text('Choose a photo')),
        if (_message != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_message!)),
      ],
    );
  }
}
