import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:cleanza/core/marketplace/provider_rating_resolver.dart';
import 'package:cleanza/core/theme/app_theme.dart';
import 'package:cleanza/features/auth/controller/firestore_provider.dart';
import 'package:cleanza/models/user_model.dart';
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
  testWidgets('incoming offer card renders provider summary and stars', (tester) async {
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
                price: 1250,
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
    expect(find.text('Elektrik'), findsOneWidget);
    expect(find.textContaining('Ahmet Usta'), findsOneWidget);
    expect(find.textContaining('1250.00'), findsOneWidget);
    expect(find.text('Teklifi Onayla'), findsOneWidget);
    expect(find.text('Yeni usta'), findsOneWidget);
    expect(find.byType(ProviderStarRating), findsOneWidget);
    expect(find.textContaining('Yarın sabah uygunum'), findsOneWidget);
    expect(find.textContaining('User'), findsNothing);
  });
}
