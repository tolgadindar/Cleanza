import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/services/provider_onboarding_guide.dart';
import '../../core/theme/app_theme.dart';
import '../support/support_call_chip.dart';
import 'provider_training_video_card.dart';

/// Icon for a [ProviderTrustPoint], by its id.
IconData providerTrustIcon(String id) {
  switch (id) {
    case 'free':
      return Icons.payments_outlined;
    case 'payment':
      return Icons.verified_user_outlined;
    case 'records':
      return Icons.fact_check_outlined;
    case 'rewards':
      return Icons.workspace_premium_outlined;
    default:
      return Icons.check_circle_outline;
  }
}

/// Top of the usta home page (İlanlar): what Cleanza is, why it can be
/// trusted and how a job runs — so an usta who has just arrived, wary of
/// scams, sees who is behind the platform and what to do next.
///
/// * The training video is always there.
/// * "Neden Cleanza" (trust) and the steps are open by default; an usta who
///   knows them can fold each one, and the choice is kept on the device so
///   the job list is not pushed down on every visit.
/// * All wording comes from [ProviderOnboardingGuide]; fixed sizes (see
///   provider_home_screen.dart). The company details are a separate block,
///   `CompanyFactsCard`, under the job list — one folded row
///   ("Şirket bilgileri") that opens on tap.
class ProviderHomeGuide extends StatefulWidget {
  const ProviderHomeGuide({super.key, required this.isApprovedProvider});

  /// Approved ustas see how a job runs; the others see the steps to approval.
  final bool isApprovedProvider;

  static const String trustPrefKey = 'provider_home_guide_trust_open';
  static const String stepsPrefKey = 'provider_home_guide_steps_open';

  @override
  State<ProviderHomeGuide> createState() => _ProviderHomeGuideState();
}

class _ProviderHomeGuideState extends State<ProviderHomeGuide> {
  bool _trustOpen = true;
  bool _stepsOpen = true;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (!mounted) return;
      setState(() {
        _trustOpen = prefs.getBool(ProviderHomeGuide.trustPrefKey) ?? true;
        _stepsOpen = prefs.getBool(ProviderHomeGuide.stepsPrefKey) ?? true;
      });
    } catch (_) {
      // No storage: both sections simply stay open.
    }
  }

  Future<void> _remember(String key, bool open) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(key, open);
    } catch (_) {
      // The choice is then only for this visit.
    }
  }

  @override
  Widget build(BuildContext context) {
    final steps = widget.isApprovedProvider ? ProviderOnboardingGuide.workSteps : ProviderOnboardingGuide.steps;
    return Column(
      key: const Key('provider_home_guide'),
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Cleanza\'da nasıl çalışılır?',
          style: TextStyle(color: AppTheme.textCream, fontSize: 18, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 4),
        Text(
          'Videoyu izleyin, adımları takip edin. Takıldığınız yerde bizi arayın.',
          style: TextStyle(color: AppTheme.secondaryGrey, fontSize: 13, height: 1.35),
        ),
        const SizedBox(height: 12),
        const ProviderTrainingVideoCard(showPoster: true),
        const SizedBox(height: 10),
        _GuidePanel(
          panelKey: const Key('provider_home_guide_trust'),
          icon: Icons.shield_outlined,
          title: ProviderOnboardingGuide.trustTitle,
          open: _trustOpen,
          onToggle: () {
            setState(() => _trustOpen = !_trustOpen);
            _remember(ProviderHomeGuide.trustPrefKey, _trustOpen);
          },
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (final point in ProviderOnboardingGuide.trustPoints)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: _IconLine(icon: providerTrustIcon(point.id), title: point.title, body: point.body),
                ),
              _IconLine(
                icon: Icons.lock_outline,
                title: 'Hesabınız size aittir',
                body: ProviderOnboardingGuide.accountSafetyNote,
              ),
              const SizedBox(height: 12),
              const SupportCallChip(label: 'Sorularınız için arayın'),
            ],
          ),
        ),
        const SizedBox(height: 10),
        _GuidePanel(
          panelKey: const Key('provider_home_guide_steps'),
          icon: Icons.format_list_numbered,
          title: widget.isApprovedProvider ? 'İş nasıl ilerler?' : 'Başlamak için adımlar',
          open: _stepsOpen,
          onToggle: () {
            setState(() => _stepsOpen = !_stepsOpen);
            _remember(ProviderHomeGuide.stepsPrefKey, _stepsOpen);
          },
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (var i = 0; i < steps.length; i++)
                Padding(
                  padding: EdgeInsets.only(bottom: i == steps.length - 1 ? 0 : 12),
                  child: _NumberedLine(number: i + 1, title: steps[i].title, body: steps[i].body),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _GuidePanel extends StatelessWidget {
  const _GuidePanel({
    required this.panelKey,
    required this.icon,
    required this.title,
    required this.open,
    required this.onToggle,
    required this.child,
  });

  final Key panelKey;
  final IconData icon;
  final String title;
  final bool open;
  final VoidCallback onToggle;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: panelKey,
      decoration: BoxDecoration(
        color: AppTheme.surfaceOlive,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppTheme.accentMustard.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          InkWell(
            borderRadius: BorderRadius.circular(16),
            onTap: onToggle,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
              child: Row(
                children: [
                  Icon(icon, color: AppTheme.accentMustard, size: 22),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      title,
                      style: TextStyle(color: AppTheme.textCream, fontSize: 15, fontWeight: FontWeight.w800),
                    ),
                  ),
                  Tooltip(
                    message: open ? 'Kapat' : 'Aç',
                    child: Icon(open ? Icons.expand_less : Icons.expand_more, color: AppTheme.secondaryGrey),
                  ),
                ],
              ),
            ),
          ),
          if (open) Padding(padding: const EdgeInsets.fromLTRB(16, 0, 16, 16), child: child),
        ],
      ),
    );
  }
}

class _IconLine extends StatelessWidget {
  const _IconLine({required this.icon, required this.title, required this.body});

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, color: AppTheme.accentMustard, size: 22),
        const SizedBox(width: 11),
        Expanded(child: _TitleBody(title: title, body: body)),
      ],
    );
  }
}

class _NumberedLine extends StatelessWidget {
  const _NumberedLine({required this.number, required this.title, required this.body});

  final int number;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 24,
          height: 24,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: AppTheme.accentMustard, shape: BoxShape.circle),
          child: Text(
            '$number',
            style: const TextStyle(color: Colors.black, fontSize: 13, fontWeight: FontWeight.w800),
          ),
        ),
        const SizedBox(width: 11),
        Expanded(child: _TitleBody(title: title, body: body)),
      ],
    );
  }
}

class _TitleBody extends StatelessWidget {
  const _TitleBody({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: TextStyle(color: AppTheme.textCream, fontSize: 14, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 3),
        Text(
          body,
          style: TextStyle(color: AppTheme.textCream.withValues(alpha: 0.72), fontSize: 12.5, height: 1.35),
        ),
      ],
    );
  }
}
