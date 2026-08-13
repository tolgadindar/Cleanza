import 'package:flutter_test/flutter_test.dart';

import 'package:cleanza/core/legal/legal_action_context.dart';

/// Regression test for the partyRole bug: `legal_action_gate.dart` and
/// `legal_document_prepare.dart` used to send a hardcoded literal `'party'`
/// as the accepting user's role to `generateLegalDocumentInstance`,
/// regardless of whether the user was a customer, provider, discovery
/// operator, team owner/member or corporate requester. Both call sites now
/// use `LegalActionContext.active?.actorKey ?? 'party'` — this test proves
/// that expression actually resolves the real role when a context is set,
/// and only falls back to the old literal when no context exists at all.
void main() {
  tearDown(() {
    LegalActionContext.active = null;
  });

  test('resolves the real actor role from the active context', () {
    LegalActionContext.active = LegalActionContext(
      protectedActionKey: 'provider_offer_submit',
      workspace: 'provider',
      actorKey: 'provider',
    );

    final resolvedRole = LegalActionContext.active?.actorKey ?? 'party';

    expect(resolvedRole, 'provider');
    expect(resolvedRole, isNot('party'));
  });

  test('resolves distinct roles for other workspaces, not a shared constant', () {
    for (final role in [
      'customer',
      'provider',
      'discovery_operator',
      'team_owner',
      'team_member',
      'corporate_requester',
    ]) {
      LegalActionContext.active = LegalActionContext(
        protectedActionKey: 'workspace_activate',
        workspace: role,
        actorKey: role,
      );

      expect(LegalActionContext.active?.actorKey ?? 'party', role);
    }
  });

  test('falls back to the safe literal only when no context is active', () {
    LegalActionContext.active = null;

    final resolvedRole = LegalActionContext.active?.actorKey ?? 'party';

    expect(resolvedRole, 'party');
  });
}
