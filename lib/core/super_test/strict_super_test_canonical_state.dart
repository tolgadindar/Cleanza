import '../../models/user_model.dart';
import 'super_test_gate.dart';
import 'super_test_persona.dart';
import 'super_test_persona_registry.dart';

/// Shared strict Super Test canonical-state predicate.
///
/// Keep authentication and routing decisions on this single definition so a
/// public login entry can never weaken the stored isolated persona.
class StrictSuperTestCanonicalState {
  StrictSuperTestCanonicalState._();

  static SuperTestPersona? personaFor(UserModel? user) {
    if (user == null ||
        UserModel.parseBool(user.isTestAccount) != true ||
        UserModel.parseBool(user.isSuperTestAccount) != true ||
        UserModel.parseBool(user.isTestData) != true ||
        (user.activeSuperTestRunId ?? '').trim().isEmpty) {
      return null;
    }

    final persona = SuperTestPersonaX.tryParse(user.activeTestPersona);
    if (persona == null ||
        !SuperTestPersonaRegistry.isValidWorkspaceForPersona(
          persona,
          user.activeWorkspace,
        )) {
      return null;
    }
    return SuperTestPersonaX.canonicalize(persona);
  }

  static bool appearsToBeStrictIdentity(UserModel user) {
    return (UserModel.parseBool(user.isTestAccount) == true &&
            UserModel.parseBool(user.isSuperTestAccount) == true) ||
        SuperTestGate.isEligibleUser(user);
  }
}
