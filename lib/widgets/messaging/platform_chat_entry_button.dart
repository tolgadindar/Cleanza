import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';
import '../../screens/chat_detail_screen.dart';

/// Shared "message the other party" entry point — used on both the customer
/// and provider sides of an active job, once a real counterpart is assigned.
/// Opens the existing platform chat screen (ChatDetailScreen), backed by
/// sendPlatformMessage / the messages+chats collections — this button only
/// fills in which job/counterpart to open, it does not duplicate the chat UI.
class PlatformChatEntryButton extends StatelessWidget {
  const PlatformChatEntryButton({
    super.key,
    required this.otherUserId,
    required this.otherUserLabel,
    this.jobId,
  });

  final String otherUserId;
  final String otherUserLabel;
  final String? jobId;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Align(
        alignment: Alignment.centerLeft,
        child: TextButton.icon(
          onPressed: () {
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => ChatDetailScreen(
                  receiverId: otherUserId,
                  receiverName: otherUserLabel,
                  jobId: jobId,
                ),
              ),
            );
          },
          icon: const Icon(Icons.chat_bubble_outline, size: 18, color: AppTheme.accentMustard),
          label: Text(
            '$otherUserLabel ile Mesajlaş',
            style: const TextStyle(color: AppTheme.accentMustard, fontWeight: FontWeight.w600),
          ),
        ),
      ),
    );
  }
}
