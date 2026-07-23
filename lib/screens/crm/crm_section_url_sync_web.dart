import 'dart:html' as html;

void listenCrmSectionUrlChanges(void Function() onChanged) {
  html.window.onHashChange.listen((_) => onChanged());
}
