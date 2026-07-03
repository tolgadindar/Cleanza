import 'package:flutter/material.dart';

import 'auth_wrapper.dart';

/// App entry: authenticated routing is handled inside AuthWrapper.
class AppStartupRouter extends StatelessWidget {
  const AppStartupRouter({super.key});

  @override
  Widget build(BuildContext context) {
    return const AuthWrapper();
  }
}
