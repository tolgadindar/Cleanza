import 'package:flutter/material.dart';

import '../core/auth/phone_auth_config.dart';

class RecaptchaContainer extends StatelessWidget {
  const RecaptchaContainer({super.key});

  @override
  Widget build(BuildContext context) => const SizedBox.shrink();
}

void registerRecaptchaContainerView() {}

bool isRecaptchaContainerInDom() => false;

bool isLocalDevHost() => false;
