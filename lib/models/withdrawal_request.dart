/// Para çekim talebi modeli
enum WithdrawalStatus {
  pending,   // Bekliyor
  approved,  // Onaylandı
  rejected,  // Reddedildi
}

class WithdrawalRequest {
  final String id;
  final String providerId;
  final double amount;
  final String iban;
  final WithdrawalStatus status;
  final DateTime createdAt;
  final DateTime? processedAt;
  final String? adminNote;

  WithdrawalRequest({
    required this.id,
    required this.providerId,
    required this.amount,
    required this.iban,
    required this.status,
    required this.createdAt,
    this.processedAt,
    this.adminNote,
  });

  factory WithdrawalRequest.fromMap(Map<String, dynamic> map) {
    return WithdrawalRequest(
      id: map['id'] ?? '',
      providerId: map['providerId'] ?? '',
      amount: (map['amount'] as num?)?.toDouble() ?? 0.0,
      iban: map['iban'] ?? '',
      status: WithdrawalStatus.values.firstWhere(
        (e) => e.toString() == 'WithdrawalStatus.${map['status']}',
        orElse: () => WithdrawalStatus.pending,
      ),
      createdAt: map['createdAt']?.toDate() ?? DateTime.now(),
      processedAt: map['processedAt']?.toDate(),
      adminNote: map['adminNote'],
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'providerId': providerId,
      'amount': amount,
      'iban': iban,
      'status': status.toString().split('.').last,
      'createdAt': createdAt,
      'processedAt': processedAt,
      'adminNote': adminNote,
    };
  }

  String get statusText {
    switch (status) {
      case WithdrawalStatus.pending:
        return 'Bekliyor';
      case WithdrawalStatus.approved:
        return 'Onaylandı';
      case WithdrawalStatus.rejected:
        return 'Reddedildi';
    }
  }
}
