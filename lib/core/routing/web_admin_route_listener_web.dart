import 'dart:html' as html;

import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';

import 'app_routes.dart';

void bindWebAdminRouteListener(VoidCallback onRouteChange) {
  if (kReleaseMode) return;

  void handleRouteChange() {
    AppRoutes.syncFromBrowser();
    SchedulerBinding.instance.addPostFrameCallback((_) => onRouteChange());
  }

  html.window.onHashChange.listen((_) => handleRouteChange());
  html.window.onPopState.listen((_) => handleRouteChange());

  SchedulerBinding.instance.addPostFrameCallback((_) {
    AppRoutes.syncFromBrowser();
    onRouteChange();
  });
}
