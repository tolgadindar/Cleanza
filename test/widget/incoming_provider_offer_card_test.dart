import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/usta_tier.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/user_model.dart';
import 'package:cleanza/screens/pro_profile_screen.dart';
import 'package:cleanza/widgets/customer/incoming_provider_offer_card.dart';
import 'package:cleanza/widgets/customer/provider_star_rating.dart';

UserModel _sampleProvider() {
  return UserModel(
    uid: 'provider1',
    email: 'usta@test.com',
    userType: 'provider',
    displayName: 'Ahmet',
    primaryCategory: 'Elektrik',
    experienceYears: 20,
    serviceCity: 'İzmir',
    serviceDistricts: const ['Konak'],
    serviceNeighborhoods: const ['Murat'],
    isProvider: true,
    providerStatus: 'approved',
    isProviderApproved: true,
    createdAt: DateTime(2024),
  );
}

void main() {
  testWidgets('the badge shows the earned tier only', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Column(children: [for (final id in [null, 'usta', 'rozetli', 'cleanza_ustasi']) UstaTierBadge(UstaTier.fromId(id))]),
      ),
    );
    expect(find.byType(Text), findsNWidgets(2));
    expect(find.text('Rozetli Usta'), findsOneWidget);
    expect(find.text('Cleanza Ustası'), findsOneWidget);
  });

  testWidgets('incoming offer card shows only customer total', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          userByIdProvider('provider1').overrideWith(
            (ref) async => _sampleProvider(),
          ),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, __) => MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: IncomingProviderOfferCard(
                providerId: 'provider1',
                customerTotal: 1229.17,
                status: 'pending',
                note: 'Yarın sabah uygunum.',
                onAccept: () {},
              ),
            ),
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Ahmet'), findsOneWidget);
    expect(find.text('Toplam ödenecek tutar'), findsOneWidget);
    expect(find.textContaining('1229.17'), findsOneWidget);
    expect(
      find.text('Bu tutara hizmet bedeli ve yasal vergiler dahildir.'),
      findsOneWidget,
    );
    expect(find.text('Usta teklifi'), findsNothing);
    expect(find.text('Cleanza hizmet bedeli'), findsNothing);
    expect(find.text('KDV'), findsNothing);
    expect(find.text('Ödeme altyapı komisyonu'), findsNothing);
    expect(find.text('Teklifi Onayla'), findsOneWidget);
    expect(find.byType(ProviderStarRating), findsOneWidget);
  });

  testWidgets('tapping the provider header opens the public profile screen', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          userByIdProvider('provider1').overrideWith(
            (ref) async => _sampleProvider(),
          ),
        ],
        child: ScreenUtilInit(
          designSize: const Size(390, 844),
          builder: (_, __) => MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: IncomingProviderOfferCard(
                providerId: 'provider1',
                customerTotal: 1229.17,
                status: 'pending',
                onAccept: () {},
              ),
            ),
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    await tester.tap(find.text('Ahmet'));
    await tester.pumpAndSettle();

    expect(find.byType(ProProfileScreen), findsOneWidget);
    // Accept button must not be reachable/triggered as a side effect of
    // the header tap navigating away — one tap, one action.
    expect(find.text('Teklifi Onayla'), findsNothing);
  });
}
