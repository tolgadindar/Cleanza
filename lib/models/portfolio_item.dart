/// Portfolyo öğesi modeli - Usta'nın tamamladığı işlerin gösterimi
class PortfolioItem {
  final String id;
  final String providerId;
  final String imageUrl;
  final String title;
  final String? description;
  final String? category;
  final DateTime createdAt;

  PortfolioItem({
    required this.id,
    required this.providerId,
    required this.imageUrl,
    required this.title,
    this.description,
    this.category,
    required this.createdAt,
  });

  factory PortfolioItem.fromMap(Map<String, dynamic> map) {
    return PortfolioItem(
      id: map['id'] ?? '',
      providerId: map['providerId'] ?? '',
      imageUrl: map['imageUrl'] ?? '',
      title: map['title'] ?? '',
      description: map['description'],
      category: map['category'],
      createdAt: map['createdAt']?.toDate() ?? DateTime.now(),
    );
  }

  Map<String, dynamic> toMap() {
    return {
      'id': id,
      'providerId': providerId,
      'imageUrl': imageUrl,
      'title': title,
      'description': description,
      'category': category,
      'createdAt': createdAt,
    };
  }

  PortfolioItem copyWith({
    String? id,
    String? providerId,
    String? imageUrl,
    String? title,
    String? description,
    String? category,
    DateTime? createdAt,
  }) {
    return PortfolioItem(
      id: id ?? this.id,
      providerId: providerId ?? this.providerId,
      imageUrl: imageUrl ?? this.imageUrl,
      title: title ?? this.title,
      description: description ?? this.description,
      category: category ?? this.category,
      createdAt: createdAt ?? this.createdAt,
    );
  }
}
