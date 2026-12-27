import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/shell/workspace_destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../core/users/contact_text.dart';
import '../../utils/feedback_utils.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../products/widgets/product_ui.dart';
import 'portfolio_service.dart';

/// Adds one work sample: a single photo, or a before and after pair.
class AddPortfolioItemScreen extends ConsumerStatefulWidget {
  const AddPortfolioItemScreen({super.key});

  @override
  ConsumerState<AddPortfolioItemScreen> createState() => _AddPortfolioItemScreenState();
}

class _AddPortfolioItemScreenState extends ConsumerState<AddPortfolioItemScreen> {
  final _title = TextEditingController();
  final _description = TextEditingController();
  bool _pair = false;
  bool _saving = false;
  Uint8List? _photo;
  Uint8List? _before;

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _pick({required bool before}) async {
    try {
      final bytes = await ref.read(portfolioServiceProvider).pickPhoto();
      if (bytes == null || !mounted) return;
      setState(() => before ? _before = bytes : _photo = bytes);
    } catch (_) {
      if (mounted) showThemedSnackBar(context, 'Fotoğraf açılamadı.', type: FeedbackType.error);
    }
  }

  String? _problem() {
    if (_pair && _before == null) return 'İşin öncesi fotoğrafını ekleyin.';
    if (_photo == null) return _pair ? 'İşin sonrası fotoğrafını ekleyin.' : 'Fotoğraf ekleyin.';
    if (_title.text.trim().isEmpty) return 'İşin adını yazın.';
    if (ContactText.isIn('${_title.text}\n${_description.text}')) {
      return 'Telefon, e-posta veya internet adresi yazılamaz.';
    }
    return null;
  }

  Future<void> _save() async {
    final problem = _problem();
    if (problem != null) {
      showThemedSnackBar(context, problem, type: FeedbackType.warning);
      return;
    }
    setState(() => _saving = true);
    try {
      await ref.read(portfolioServiceProvider).add(
            photo: _photo!,
            before: _pair ? _before : null,
            title: _title.text.trim(),
            description: _description.text.trim(),
          );
      if (!mounted) return;
      showThemedSnackBar(context, 'Profilinize eklendi.', type: FeedbackType.success);
      Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      showThemedSnackBar(context, SafeUserError.messageFor(e), type: FeedbackType.error);
    }
  }

  Widget _slot(String label, Uint8List? bytes, {required bool before}) => AspectRatio(
        aspectRatio: 1,
        child: InkWell(
          onTap: _saving ? null : () => _pick(before: before),
          borderRadius: BorderRadius.circular(14),
          child: bytes != null
              ? ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: Image.memory(bytes, fit: BoxFit.cover, semanticLabel: label),
                )
              : SectionCard(
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.add_a_photo_outlined, color: AppTheme.accentMustard, size: 32),
                        const SizedBox(height: 8),
                        titleText(label),
                      ],
                    ),
                  ),
                ),
        ),
      );

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: AppTheme.backgroundOlive,
        appBar: const CleanzaWorkspaceAppBar(workspace: WorkspaceKind.provider, title: 'Fotoğraf ekle'),
        body: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 560),
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                SegmentedButton<bool>(
                  showSelectedIcon: false,
                  segments: const [
                    ButtonSegment(value: false, label: Text('Tek fotoğraf')),
                    ButtonSegment(value: true, label: Text('Öncesi ve sonrası')),
                  ],
                  selected: {_pair},
                  onSelectionChanged: _saving ? null : (value) => setState(() => _pair = value.first),
                ),
                const SizedBox(height: 16),
                if (_pair)
                  Row(
                    children: [
                      Expanded(child: _slot('Öncesi', _before, before: true)),
                      const SizedBox(width: 12),
                      Expanded(child: _slot('Sonrası', _photo, before: false)),
                    ],
                  )
                else
                  _slot('Fotoğraf seç', _photo, before: false),
                const SizedBox(height: 16),
                TextField(
                  controller: _title,
                  maxLength: 60,
                  style: TextStyle(color: AppTheme.textCream),
                  decoration: const InputDecoration(
                    labelText: 'İşin adı',
                    hintText: 'Örnek: Banyo bataryası değişimi',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: _description,
                  maxLength: 300,
                  maxLines: 3,
                  style: TextStyle(color: AppTheme.textCream),
                  decoration: const InputDecoration(
                    labelText: 'Açıklama (isteğe bağlı)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 8),
                mutedText('Yalnız kendi yaptığınız işi ekleyin ve müşterinizden izin alın. '
                    'Fotoğrafta yüz, açık adres, plaka veya telefon görünmesin.'),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _saving ? null : _save,
                  child: Text(_saving ? 'Yükleniyor' : 'Profilime ekle'),
                ),
              ],
            ),
          ),
        ),
      );
}
