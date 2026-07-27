export 'customer_price_research_screen.dart';

import 'package:flutter/material.dart';

import 'customer_price_research_screen.dart';

/// Backward-compatible alias — delegates to [CustomerPriceResearchScreen].
class CustomerPriceEstimateScreen extends StatelessWidget {
  const CustomerPriceEstimateScreen({
    super.key,
    required this.category,
    required this.city,
    this.district,
    this.isLargeUncertain = false,
    this.testRunId,
  });

  final String category;
  final String city;
  final String? district;
  final bool isLargeUncertain;
  final String? testRunId;

  @override
  Widget build(BuildContext context) {
    return CustomerPriceResearchScreen(
      category: category,
      city: city,
      district: district,
      testRunId: testRunId,
    );
  }
}
