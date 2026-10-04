import 'package:flutter/material.dart';
import '../../widgets/shell/cleanza_workspace_app_bar.dart';
import '../../core/shell/workspace_destinations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/errors/safe_user_error.dart';
import '../../core/theme/app_theme.dart';
import '../../features/auth/controller/auth_provider.dart';
import '../../services/scheduling_service.dart';
import '../../widgets/assistant/cleanza_assistant_role.dart';
import '../../widgets/assistant/cleanza_assistant_launcher.dart';

class ProviderScheduleScreen extends ConsumerStatefulWidget {
  const ProviderScheduleScreen({super.key});

  @override
  ConsumerState<ProviderScheduleScreen> createState() =>
      _ProviderScheduleScreenState();
}

class _ProviderScheduleScreenState
    extends ConsumerState<ProviderScheduleScreen> {
  final _service = SchedulingService();
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _calendar;
  Map<String, dynamic>? _capacity;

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
      final uid = ref.read(currentUserProvider).valueOrNull?.uid;
      if (uid == null) throw StateError('auth');
      final calendar = await _service.getProviderCalendar(providerId: uid);
      final capacity = await _service.getProviderCapacity(providerId: uid);
      if (!mounted) return;
      setState(() {
        _calendar = calendar;
        _capacity = capacity;
      });
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _error = SafeUserError.messageFor(
          e,
          fallback: SafeUserError.generalActionFailure,
        ),
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final calendar = Map<String, dynamic>.from(
      (_calendar?['calendar'] as Map?) ?? const {},
    );
    final blocks = (_calendar?['blocks'] as List?) ?? const [];

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: const CleanzaWorkspaceAppBar(
        workspace: WorkspaceKind.provider,
        title: 'Müsaitlik ve Takvim',
      ),
      body: CleanzaAssistantOverlay(
        role: CleanzaAssistantRole.provider,
        bottomOffset: 16,
        child: _loading
            ? Center(
                child: CircularProgressIndicator(color: AppTheme.accentMustard),
              )
            : _error != null
            ? Center(
                child: Text(
                  _error!,
                  style: TextStyle(color: AppTheme.textCream),
                ),
              )
            : RefreshIndicator(
                color: AppTheme.accentMustard,
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    _sectionTitle('Bugünkü işler'),
                    Text(
                      'Aktif: ${_capacity?['activeJobCount'] ?? 0} / ${_capacity?['maxConcurrentJobs'] ?? 0}',
                      style: TextStyle(color: AppTheme.textCream),
                    ),
                    const SizedBox(height: 16),
                    _sectionTitle('Müsaitlik'),
                    _row(
                      'Çalışma saatleri',
                      '${calendar['shiftStart'] ?? '09:00'} - ${calendar['shiftEnd'] ?? '19:00'}',
                    ),
                    _row(
                      'Günlük limit',
                      '${_capacity?['bookedToday'] ?? 0} / ${_capacity?['maxDailyJobs'] ?? 0}',
                    ),
                    _row(
                      'Kalan kapasite',
                      '${_capacity?['remainingCapacity'] ?? 0}',
                    ),
                    const SizedBox(height: 16),
                    _sectionTitle('Acil işlere açığım'),
                    _row(
                      'Durum',
                      calendar['emergencyAvailable'] == false
                          ? 'Kapalı'
                          : 'Açık',
                    ),
                    const SizedBox(height: 16),
                    _sectionTitle('İzin / Kapalı saat'),
                    if (blocks.isEmpty)
                      Text(
                        'Kayıtlı kapalı saat yok.',
                        style: TextStyle(color: AppTheme.secondaryGrey),
                      )
                    else
                      ...blocks.take(8).map((b) {
                        final block = Map<String, dynamic>.from(b as Map);
                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            '${block['blockType'] ?? 'kapalı'}',
                            style: TextStyle(color: AppTheme.textCream),
                          ),
                          subtitle: Text(
                            '${block['startAt'] ?? ''} - ${block['endAt'] ?? ''}',
                            style: TextStyle(
                              color: AppTheme.secondaryGrey,
                              fontSize: 11,
                            ),
                          ),
                        );
                      }),
                  ],
                ),
              ),
      ),
    );
  }

  Widget _sectionTitle(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text(
      text,
      style: TextStyle(
        color: AppTheme.accentMustard,
        fontWeight: FontWeight.w700,
        fontSize: 14,
      ),
    ),
  );

  Widget _row(String label, String value) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(color: AppTheme.secondaryGrey),
          ),
        ),
        Text(value, style: TextStyle(color: AppTheme.textCream)),
      ],
    ),
  );
}
