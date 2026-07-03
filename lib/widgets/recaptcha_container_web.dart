import 'dart:html' as html;
import 'dart:ui_web' as ui_web;

import 'package:flutter/material.dart';

import '../core/auth/phone_auth_config.dart';

const String _kRecaptchaViewType = 'cleanza-recaptcha-container-view';

bool _recaptchaViewRegistered = false;

void registerRecaptchaContainerView() {
  if (_recaptchaViewRegistered) return;
  ui_web.platformViewRegistry.registerViewFactory(
    _kRecaptchaViewType,
    (int viewId) {
      final element = html.DivElement()
        ..id = kRecaptchaContainerId
        ..style.width = '100%'
        ..style.minHeight = '78px'
        ..style.display = 'flex'
        ..style.justifyContent = 'center'
        ..style.alignItems = 'center'
        ..style.overflow = 'visible';
      return element;
    },
  );
  _recaptchaViewRegistered = true;
}

bool isRecaptchaContainerInDom() {
  return html.document.getElementById(kRecaptchaContainerId) != null;
}

bool isLocalDevHost() {
  final host = html.window.location.hostname;
  return host == 'localhost' || host == '127.0.0.1';
}

class RecaptchaContainer extends StatelessWidget {
  const RecaptchaContainer({super.key});

  @override
  Widget build(BuildContext context) {
    registerRecaptchaContainerView();
    return const SizedBox(
      height: 78,
      width: double.infinity,
      child: HtmlElementView(viewType: _kRecaptchaViewType),
    );
  }
}
