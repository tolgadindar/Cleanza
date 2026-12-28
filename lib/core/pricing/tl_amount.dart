/// The only reader of TL amounts typed by people. Never `double.tryParse` a
/// typed amount: it reads "1.500" as 1,5 TL.
library;

/// An amount typed the Turkish way: "1500", "1.500", "1.500,00", "1500,5".
/// One dot followed by one or two digits is read as decimals ("1500.5").
/// Null when the text is not clearly one amount.
double? parseTlAmount(String raw) {
  var s = raw.replaceAll(RegExp(r'\s|₺|TL', caseSensitive: false), '');
  if (RegExp(r'^\d{1,3}(\.\d{3})+(,\d{1,2})?$').hasMatch(s)) {
    s = s.replaceAll('.', '');
  } else if (!RegExp(r'^\d+([.,]\d{1,2})?$').hasMatch(s)) {
    return null;
  }
  return double.tryParse(s.replaceAll(',', '.'));
}

/// A stored amount back into an input field.
String tlInputText(num value) =>
    value % 1 == 0 ? value.toInt().toString() : value.toString().replaceAll('.', ',');
