/// Finds phone numbers, e-mail and web addresses in text an usta writes for
/// customers. Work arranged outside Cleanza has no payment protection, so such
/// text is refused when written and masked when an older entry has it.
class ContactText {
  ContactText._();

  static final RegExp _pattern = RegExp(
    r'(?:(?:\+|00)?90[\s.\-/()]*|0[\s.\-/()]*)?\(?5\d{2}\)?[\s.\-/]*\d{3}[\s.\-/]*\d{2}[\s.\-/]*\d{2}(?!\d)'
    r'|[\w.+\-]+@[\w\-]+\.[\w.\-]+'
    r'|(?:https?://|www\.)\S+'
    r'|\b(?:wa\.me|t\.me|instagram\.com|facebook\.com)/\S*',
    caseSensitive: false,
  );

  static bool isIn(String text) => _pattern.hasMatch(text);

  static String hide(String text) => text.replaceAll(_pattern, '•••');
}
