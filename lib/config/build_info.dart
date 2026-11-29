/// Build stamp shown in the CRM menu so the owner can tell which build a given
/// domain serves. `tools/deploy_web.ps1` sets it to `<git short hash> <date>`;
/// a plain `flutter run` / `flutter build` shows [kBuildId] as `yerel-derleme`.
const String kBuildId = String.fromEnvironment(
  'CLEANZA_BUILD_ID',
  defaultValue: 'yerel-derleme',
);
