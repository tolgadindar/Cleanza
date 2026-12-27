/// One work sample of an usta (`portfolios/{id}`). [imageUrl] is the finished
/// work, so an older app version still shows a pair as a single photo.
class PortfolioItem {
  const PortfolioItem({
    required this.id,
    required this.imageUrl,
    required this.title,
    this.beforeImageUrl,
    this.description = '',
  });

  factory PortfolioItem.fromMap(Map<String, dynamic> map) {
    final before = map['beforeImageUrl']?.toString().trim() ?? '';
    return PortfolioItem(
      id: map['id']?.toString() ?? '',
      imageUrl: map['imageUrl']?.toString() ?? '',
      title: map['title']?.toString() ?? '',
      beforeImageUrl: before.isEmpty ? null : before,
      description: map['description']?.toString() ?? '',
    );
  }

  final String id;
  final String imageUrl;
  final String title;
  final String? beforeImageUrl;
  final String description;

  bool get isPair => beforeImageUrl != null;
}
