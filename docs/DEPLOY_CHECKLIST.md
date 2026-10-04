# Cleanza deploy checklist

Production deploys are manual and deliberate. Nothing here is automated on
purpose: a person confirms each step.

## Before any deploy
1. Work from the canonical worktree/branch (`C:\Cleanza\cleanza_phase2_clean`,
   `phase2-clean-rebuild-20260718`). `git status` must show only files you
   expect; local logs, credentials and `.tool-results/` are never committed.
2. CI is green on the commit you are deploying (GitHub Actions: Flutter + Functions).
3. Functions: `cd functions && npm run build && npm test` (544 tests at last count).
   `functions/lib/**` is what actually deploys - confirm the compiled `.js` is
   newer than its `.ts`.
4. Flutter: `flutter analyze` (no errors), `flutter test`.
5. Security-sensitive changes (`firestore.rules`, `storage.rules`, callables that
   delete or move money): say in the commit which paths/actors are affected.

## Web (hosting)
1. `flutter build web --release`. Do not start another build until the deploy
   finishes (a rebuild mid-upload causes "content hash doesn't match").
2. `firebase deploy --project cleanza-d4662 --only hosting:landing,hosting:app,hosting:admin`
   (all three targets serve the same `build/web`).
3. Verify live: `curl -s https://www.cleanza.com.tr/main.dart.js | md5sum` must
   start with the same 12 characters as `build/web/main.dart.js`.

## Functions
- Deploy only what changed: `--only functions:nameA,functions:nameB`. Never a
  whole-project `firebase deploy`.
- Verify: `firebase functions:list --project cleanza-d4662` shows the names.
- After a payment-related deploy: watch `firebase functions:log` for
  `IYZICO_CALLBACK_REJECTED` and `PAYMENT_RECEIVED_NOTIFY_FAILED`.

## Android
1. Bump `version:` in `pubspec.yaml` (the `+N` build number must be higher than
   anything already uploaded).
2. `flutter build appbundle --release` (signed with the project's release key;
   never read or commit `android/key.properties`).
3. Upload `build/app/outputs/bundle/release/app-release.aab` in Play Console.
   A successful build is not an interactive Android pass - test on a device.

## After the deploy
- One live regression check of the flow you changed (customer job -> payment ->
  usta notification; CRM Ödemeler).
- Commit the working tree (small, described commits) the same day. Do not push
  without approval.

## Rollback
- Hosting: Firebase console > Hosting > release history > roll back the target.
- Functions: redeploy the previous commit's `functions/lib` for the affected
  functions (only possible if that commit exists - which is why commits matter).
