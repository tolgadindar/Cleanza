String cleanDescription(String description) {
  if (description.isEmpty) return description;
  
  return description.split('\n').map((line) {
    String trimmed = line.trim();
    if (trimmed.isEmpty) return line;

    // Remove existing bullet to process the content
    String content = trimmed;
    bool hadBullet = false;
    if (trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*')) {
      content = trimmed.substring(1).trim();
      hadBullet = true;
    }

    int colonIndex = content.indexOf(':');
    
    if (colonIndex > 0) {
      String keyPart = content.substring(0, colonIndex).trim();
      
      // Decide whether to treat this as a Key:Value pair to strip the Key
      bool shouldStripKey = false;
      
      // 1. If line had a bullet, we assume it's a structured list item (Question: Answer)
      if (hadBullet) {
        shouldStripKey = true;
      } 
      // 2. If no bullet, checks if it looks like a technical key (e.g. q_main_type)
      else {
        // Technical keys usually don't have spaces and often contain underscores
        bool isTechnicalKey = (keyPart.startsWith("q_") || keyPart.contains("_")) && !keyPart.contains(" ");
        if (isTechnicalKey) {
          shouldStripKey = true;
        }
      }
      
      if (shouldStripKey && colonIndex < content.length - 1) {
         String val = content.substring(colonIndex + 1).trim();
         return "• $val";
      }
    }

    // If no colon split happened, but we found a bullet, preserve/ensure bullet
    if (hadBullet) {
      return "• $content";
    }

    // Fallback: preserve original line
    return line;
  }).join('\n');
}
