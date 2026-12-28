import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../super_test/super_test_persona.dart';
import '../super_test/super_test_persona_registry.dart';

/// High-level authenticated workspace kinds for the adaptive shell.
enum WorkspaceKind {
  customer,
  provider,
  corporate,
  discoveryOperator,
  teamOwner,
  teamManager,
  teamLeader,
  teamMember,
  admin,
}

extension WorkspaceKindX on WorkspaceKind {
  String get labelTr {
    switch (this) {
      case WorkspaceKind.customer:
        return 'Müşteri';
      case WorkspaceKind.provider:
        return 'Onaylı Usta';
      case WorkspaceKind.corporate:
        return 'Kurumsal';
      case WorkspaceKind.discoveryOperator:
        return 'Keşif Operatörü';
      case WorkspaceKind.teamOwner:
      case WorkspaceKind.teamManager:
      case WorkspaceKind.teamLeader:
        return 'Ekip Lideri';
      case WorkspaceKind.teamMember:
        return 'Ekip Üyesi';
      case WorkspaceKind.admin:
        return 'Yönetim';
    }
  }

  String get storageKey {
    switch (this) {
      case WorkspaceKind.customer:
        return 'customer';
      case WorkspaceKind.provider:
        return 'provider';
      case WorkspaceKind.corporate:
        return 'corporate';
      case WorkspaceKind.discoveryOperator:
        return 'discovery_operator';
      case WorkspaceKind.teamOwner:
        return 'team_owner';
      case WorkspaceKind.teamManager:
        return 'team_manager';
      case WorkspaceKind.teamLeader:
        return 'team_leader';
      case WorkspaceKind.teamMember:
        return 'team_member';
      case WorkspaceKind.admin:
        return 'admin';
    }
  }

  static WorkspaceKind fromPersona(SuperTestPersona persona) {
    switch (persona) {
      case SuperTestPersona.customer:
        return WorkspaceKind.customer;
      case SuperTestPersona.corporateRequester:
        return WorkspaceKind.corporate;
      case SuperTestPersona.providerNormal:
      case SuperTestPersona.providerBadged:
      case SuperTestPersona.providerEmergency:
      case SuperTestPersona.providerPestControl:
      case SuperTestPersona.providerPeriodicSpecialist:
        return WorkspaceKind.provider;
      case SuperTestPersona.discoveryOperator:
        return WorkspaceKind.discoveryOperator;
      case SuperTestPersona.teamOwner:
      case SuperTestPersona.teamManager:
      case SuperTestPersona.teamLeader:
        return WorkspaceKind.teamLeader;
      case SuperTestPersona.teamMember:
        return WorkspaceKind.teamMember;
    }
  }

  static WorkspaceKind fromStorage(String? raw) {
    switch ((raw ?? '').trim()) {
      case 'customer':
        return WorkspaceKind.customer;
      case 'provider':
      case 'provider_normal':
      case 'provider_badged':
      case 'provider_emergency':
      case 'provider_pest_control':
      case 'provider_periodic_specialist':
        return WorkspaceKind.provider;
      case 'corporate':
      case 'corporate_requester':
      case 'kurumsal':
        return WorkspaceKind.corporate;
      case 'discovery_operator':
        return WorkspaceKind.discoveryOperator;
      case 'team_owner':
      case 'team_manager':
      case 'team_leader':
        return WorkspaceKind.teamLeader;
      case 'team_member':
        return WorkspaceKind.teamMember;
      case 'admin':
        return WorkspaceKind.admin;
      default:
        return WorkspaceKind.customer;
    }
  }

  /// Prefer registry label when storage key is known.
  String get chipLabelTr {
    final fromRegistry = SuperTestPersonaRegistry.workspaceLabelTr(storageKey);
    if (fromRegistry != storageKey) return fromRegistry;
    return labelTr;
  }
}

/// Primary navigation destination for a workspace shell.
class WorkspaceDestination {
  const WorkspaceDestination({
    required this.id,
    required this.label,
    required this.icon,
    this.selectedIcon,
    this.shortLabel,
    this.badgeCount = 0,
  });

  final String id;
  final String label;
  final IconData icon;
  final IconData? selectedIcon;

  /// Bottom-bar text for screens too narrow for [label]; page titles keep [label].
  final String? shortLabel;

  /// Count shown on the icon (cart, waiting jobs, unread messages); hidden
  /// when zero.
  final int badgeCount;

  WorkspaceDestination withBadge(int count) => WorkspaceDestination(
    id: id,
    label: label,
    icon: icon,
    selectedIcon: selectedIcon,
    shortLabel: shortLabel,
    badgeCount: count,
  );

  Widget _badged(IconData data) => badgeCount > 0
      ? Badge(
          backgroundColor: const Color(0xFFD32F2F),
          textColor: Colors.white,
          label: Text(badgeCount > 99 ? '99+' : '$badgeCount'),
          child: Icon(data),
        )
      : Icon(data);

  NavigationDestination toNavDestination({String? text}) =>
      NavigationDestination(
        icon: _badged(icon),
        selectedIcon: _badged(selectedIcon ?? icon),
        label: text ?? label,
      );

  NavigationRailDestination toRailDestination() => NavigationRailDestination(
    icon: _badged(icon),
    selectedIcon: _badged(selectedIcon ?? icon),
    label: Text(label),
  );
}

/// Role-specific primary destinations (account always last as "Hesap").
class WorkspaceDestinationCatalog {
  WorkspaceDestinationCatalog._();

  static const account = WorkspaceDestination(
    id: 'account',
    label: 'Hesap',
    icon: Icons.person_outline,
    selectedIcon: Icons.person,
  );

  static List<WorkspaceDestination> forKind(WorkspaceKind kind) {
    switch (kind) {
      case WorkspaceKind.teamOwner:
      case WorkspaceKind.teamManager:
      case WorkspaceKind.teamLeader:
        // Canonical Team Leader shell — sole operational authority.
        return const [
          WorkspaceDestination(
            id: 'projects',
            label: 'Projeler',
            icon: Icons.work_outline,
            selectedIcon: Icons.work,
          ),
          WorkspaceDestination(
            id: 'offers',
            label: 'Teklifler',
            icon: Icons.local_offer_outlined,
            selectedIcon: Icons.local_offer,
          ),
          WorkspaceDestination(
            id: 'team',
            label: 'Ekip',
            icon: Icons.groups_outlined,
            selectedIcon: Icons.groups,
          ),
          WorkspaceDestination(
            id: 'planning',
            label: 'Planlama',
            icon: Icons.event_note_outlined,
            selectedIcon: Icons.event_note,
          ),
          account,
        ];
      case WorkspaceKind.teamMember:
        return const [
          WorkspaceDestination(
            id: 'my_tasks',
            label: 'Görevlerim',
            icon: Icons.checklist_outlined,
            selectedIcon: Icons.checklist,
          ),
          WorkspaceDestination(
            id: 'active_task',
            label: 'Aktif Görev',
            icon: Icons.pending_actions_outlined,
            selectedIcon: Icons.pending_actions,
          ),
          WorkspaceDestination(
            id: 'evidence',
            label: 'Kanıtlar',
            icon: Icons.photo_camera_outlined,
            selectedIcon: Icons.photo_camera,
          ),
          account,
        ];
      case WorkspaceKind.provider:
        return const [
          WorkspaceDestination(
            id: 'jobs',
            label: 'İşler',
            icon: Icons.home_repair_service_outlined,
            selectedIcon: Icons.home_repair_service,
          ),
          WorkspaceDestination(
            id: 'ekipler',
            label: 'Ekipler',
            icon: Icons.groups_outlined,
            selectedIcon: Icons.groups,
          ),
          WorkspaceDestination(
            id: 'active_job',
            label: 'Aktif İş',
            icon: Icons.play_circle_outline,
            selectedIcon: Icons.play_circle,
          ),
          WorkspaceDestination(
            id: 'offers',
            label: 'Teklifler',
            icon: Icons.local_offer_outlined,
            selectedIcon: Icons.local_offer,
          ),
          account,
        ];
      case WorkspaceKind.discoveryOperator:
        return const [
          WorkspaceDestination(
            id: 'discovery_requests',
            label: 'Keşif Talepleri',
            icon: Icons.search_outlined,
            selectedIcon: Icons.search,
          ),
          WorkspaceDestination(
            id: 'active_discovery',
            label: 'Aktif Keşif',
            icon: Icons.explore_outlined,
            selectedIcon: Icons.explore,
          ),
          WorkspaceDestination(
            id: 'reports',
            label: 'Raporlar',
            icon: Icons.description_outlined,
            selectedIcon: Icons.description,
          ),
          account,
        ];
      case WorkspaceKind.customer:
        return const [
          WorkspaceDestination(
            id: 'home',
            label: 'Ana Sayfa',
            icon: Icons.home_outlined,
            selectedIcon: Icons.home,
          ),
          // Aktif iş ve proje tek sekmede (CustomerJobsTab).
          WorkspaceDestination(
            id: 'active_job',
            label: 'İşlerim',
            icon: Icons.work_outline,
            selectedIcon: Icons.work,
          ),
          WorkspaceDestination(
            id: 'messages',
            label: 'Mesajlar',
            icon: Icons.chat_bubble_outline,
            selectedIcon: Icons.chat_bubble,
          ),
          // Searchable category catalog down to sub-titles; sits right before
          // the account tab (account stays last).
          WorkspaceDestination(
            id: 'categories',
            label: 'Kategoriler',
            shortLabel: 'Kategori',
            icon: Icons.grid_view_outlined,
            selectedIcon: Icons.grid_view_rounded,
          ),
          // Ürün + montaj kataloğu (lib/features/products).
          WorkspaceDestination(
            id: 'products',
            label: 'Ürünler',
            icon: Icons.storefront_outlined,
            selectedIcon: Icons.storefront,
          ),
          WorkspaceDestination(
            id: 'cart',
            label: 'Sepet',
            icon: Icons.shopping_cart_outlined,
            selectedIcon: Icons.shopping_cart,
          ),
          account,
        ];
      case WorkspaceKind.corporate:
        return const [
          WorkspaceDestination(
            id: 'home',
            label: 'Ana Sayfa',
            icon: Icons.home_outlined,
            selectedIcon: Icons.home,
          ),
          WorkspaceDestination(
            id: 'requests',
            label: 'Talepler',
            icon: Icons.assignment_outlined,
            selectedIcon: Icons.assignment,
          ),
          WorkspaceDestination(
            id: 'maintenance',
            label: 'Bakım Planları',
            icon: Icons.calendar_month_outlined,
            selectedIcon: Icons.calendar_month,
          ),
          WorkspaceDestination(
            id: 'reports',
            label: 'Raporlar',
            icon: Icons.bar_chart_outlined,
            selectedIcon: Icons.bar_chart,
          ),
          WorkspaceDestination(
            id: 'team',
            label: 'Ekip',
            icon: Icons.groups_outlined,
            selectedIcon: Icons.groups,
          ),
          WorkspaceDestination(
            id: 'invoices',
            label: 'Faturalar',
            icon: Icons.receipt_long_outlined,
            selectedIcon: Icons.receipt_long,
          ),
          account,
        ];
      case WorkspaceKind.admin:
        return const [
          WorkspaceDestination(
            id: 'dashboard',
            label: 'Panel',
            icon: Icons.dashboard_outlined,
            selectedIcon: Icons.dashboard,
          ),
          account,
        ];
    }
  }
}

/// Breakpoints for adaptive primary navigation.
class ShellBreakpoints {
  /// Keep the five primary actions thumb-reachable on phones, tablets and
  /// compact browser windows. A rail is reserved for genuinely wide layouts.
  static const double compactMax = 1200;
  static const double mediumMax = 1440;

  static ShellNavMode modeForWidth(double width) {
    // Web is the "hepsiburada.com" style mobile-first product now (see
    // cleanza.com.tr work, 2026-09-29) — the unstyled side rail at desktop
    // browser widths looked broken/off-brand, not a deliberate alternate
    // layout. Always use the same polished bottom bar on web, regardless of
    // window width; only native (Android/tablet) still adapts by width.
    if (kIsWeb) return ShellNavMode.bottomBar;
    if (width < compactMax) return ShellNavMode.bottomBar;
    if (width < mediumMax) return ShellNavMode.rail;
    return ShellNavMode.extendedRail;
  }
}

enum ShellNavMode { bottomBar, rail, extendedRail }
