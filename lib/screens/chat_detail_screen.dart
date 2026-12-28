import 'package:flutter/material.dart';
import '../widgets/shell/cleanza_workspace_app_bar.dart';
import 'package:uuid/uuid.dart'; // Job ID için
import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import '../features/auth/controller/firestore_provider.dart';
import '../features/auth/controller/auth_provider.dart';
import '../models/message_model.dart';
import '../core/users/public_display_name.dart';
import '../models/job_card.dart';
import '../core/pricing/tl_amount.dart';
import '../core/theme/app_theme.dart';
import '../core/constants/app_constants.dart';
import '../core/conduct/contextual_conduct_warning_banner.dart';
import '../core/conduct/contextual_warning_catalog.dart';
import '../utils/feedback_utils.dart'; // Snackbar için
import '../services/customer_integrity_service.dart';

class ChatDetailScreen extends ConsumerStatefulWidget {
  final String receiverId; // Kiminle konuşuyoruz? (User ID)
  final String?
  receiverName; // Alıcı adı (opsiyonel, Firestore'dan çekilebilir)
  final String? jobId; // İlgili iş ID'si (opsiyonel)

  const ChatDetailScreen({
    super.key,
    required this.receiverId,
    this.receiverName,
    this.jobId,
  });

  @override
  ConsumerState<ChatDetailScreen> createState() => _ChatDetailScreenState();
}

class _ChatDetailScreenState extends ConsumerState<ChatDetailScreen> {
  final TextEditingController _messageController = TextEditingController();
  final Color kNavyBlue = AppTheme.backgroundOlive;
  final ScrollController _scrollController = ScrollController();

  bool _isFavorite = false;

  @override
  void initState() {
    super.initState();
    // Sayfa açıldığında favori durumunu kontrol et
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _checkIfFavorite();
    });
  }

  Future<void> _checkIfFavorite() async {
    final user = await ref.read(currentUserModelProvider.future);
    if (user != null && user.favoriteProviders != null) {
      if (mounted) {
        setState(() {
          _isFavorite = user.favoriteProviders!.contains(widget.receiverId);
        });
      }
    }
  }

  Future<void> _toggleFavorite() async {
    final user = await ref.read(currentUserModelProvider.future);
    if (user == null) return;

    List<String> currentFavorites = List.from(user.favoriteProviders ?? []);

    if (_isFavorite) {
      currentFavorites.remove(widget.receiverId);
    } else {
      currentFavorites.add(widget.receiverId);
    }

    try {
      final updatedUser = user.copyWith(favoriteProviders: currentFavorites);
      await ref.read(firestoreServiceProvider).updateUser(updatedUser);
      ref.invalidate(currentUserModelProvider); // Provider'ı yenile

      if (mounted) {
        setState(() {
          _isFavorite = !_isFavorite;
        });
        showThemedSnackBar(
          context,
          _isFavorite ? "Favorilere eklendi" : "Favorilerden çıkarıldı",
          type: FeedbackType.success,
        );
      }
    } catch (e) {
      if (mounted) {
        showThemedSnackBar(
          context,
          "İşlem başarısız: $e",
          type: FeedbackType.error,
        );
      }
    }
  }

  @override
  void dispose() {
    _messageController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _sendMessage() async {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null || _messageController.text.trim().isEmpty) {
      return;
    }

    try {
      final firestoreService = ref.read(firestoreServiceProvider);

      // Gönderen ve alıcı isimlerini al
      final senderModel = ref.read(currentUserModelProvider).value;
      final senderName =
          senderModel?.abbreviatedPublicName ??
          PublicDisplayName.fromLegacyDisplayName(currentUser.displayName);
      final receiverData = await ref.read(
        userByIdProvider(widget.receiverId).future,
      );
      final receiverName = PublicDisplayName.forUser(
        receiverData,
        fallback: widget.receiverName ?? PublicDisplayName.providerFallback,
      );

      await firestoreService.sendMessage(
        senderId: currentUser.uid,
        receiverId: widget.receiverId,
        text: _messageController.text.trim(),
        jobId: widget.jobId,
        senderName: senderName,
        receiverName: receiverName,
      );
      _messageController.clear();

      // Mesajları okundu olarak işaretle
      await firestoreService.markMessagesAsRead(
        currentUser.uid,
        widget.receiverId,
      );

      // Scroll to bottom
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 300),
          curve: Curves.easeOut,
        );
      }
    } catch (e) {
      if (mounted) {
        final message = e.toString().replaceFirst('Exception: ', '');
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(message)));
      }
    }
  }

  Future<void> _showOfferDialog() async {
    final TextEditingController descController = TextEditingController();
    final TextEditingController budgetController = TextEditingController();
    DateTime? selectedDate;
    TimeOfDay? selectedTime;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppTheme.surfaceOlive,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (context) => StatefulBuilder(
        builder: (context, setModalState) {
          return Padding(
            padding: EdgeInsets.only(
              bottom: MediaQuery.of(context).viewInsets.bottom + 20,
              left: 20,
              right: 20,
              top: 20,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  "Tekrar Çalışma Teklifi",
                  style: TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.bold,
                    color: AppTheme.textCream,
                  ),
                ),
                SizedBox(height: 20.h),

                // Tarih ve Saat Seçimi
                Row(
                  children: [
                    Expanded(
                      child: InkWell(
                        onTap: () async {
                          final date = await showDatePicker(
                            context: context,
                            initialDate: DateTime.now(),
                            firstDate: DateTime.now(),
                            lastDate: DateTime.now().add(
                              const Duration(
                                days: AppConstants.defaultJobDateRangeDays,
                              ),
                            ),
                          );
                          if (date != null) {
                            setModalState(() => selectedDate = date);
                          }
                        },
                        child: Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            border: Border.all(
                              color: AppTheme.secondaryGrey.withOpacity(0.5),
                            ),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                Icons.calendar_today,
                                color: AppTheme.textCream,
                                size: 18,
                              ),
                              SizedBox(width: 8.w),
                              Text(
                                selectedDate != null
                                    ? "${selectedDate!.day}/${selectedDate!.month}/${selectedDate!.year}"
                                    : "Tarih Seç",
                                style: TextStyle(
                                  color: AppTheme.textCream,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    SizedBox(width: 12.w),
                    Expanded(
                      child: InkWell(
                        onTap: () async {
                          final time = await showTimePicker(
                            context: context,
                            initialTime: TimeOfDay.now(),
                          );
                          if (time != null) {
                            setModalState(() => selectedTime = time);
                          }
                        },
                        child: Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            border: Border.all(
                              color: AppTheme.secondaryGrey.withOpacity(0.5),
                            ),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                Icons.access_time,
                                color: AppTheme.textCream,
                                size: 18,
                              ),
                              SizedBox(width: 8.w),
                              Text(
                                selectedTime != null
                                    ? selectedTime!.format(context)
                                    : "Saat Seç",
                                style: TextStyle(
                                  color: AppTheme.textCream,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                SizedBox(height: 16.h),

                // İş Açıklaması
                TextField(
                  controller: descController,
                  style: TextStyle(color: AppTheme.textCream),
                  decoration: InputDecoration(
                    hintText: "İş hakkında kısa bilgi (örn: Salon temizliği)",
                    hintStyle: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.6),
                    ),
                    filled: true,
                    fillColor: kNavyBlue.withOpacity(0.3),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                ),
                SizedBox(height: 16.h),

                // Bütçe
                TextField(
                  controller: budgetController,
                  keyboardType: TextInputType.number,
                  style: TextStyle(color: AppTheme.textCream),
                  decoration: InputDecoration(
                    hintText: "Bütçe (TL)",
                    hintStyle: TextStyle(
                      color: AppTheme.textCream.withOpacity(0.6),
                    ),
                    prefixIcon: Icon(
                      Icons.currency_lira,
                      color: AppTheme.textCream,
                    ),
                    filled: true,
                    fillColor: kNavyBlue.withOpacity(0.3),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                ),
                SizedBox(height: 20.h),

                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: () async {
                      if (selectedDate == null ||
                          selectedTime == null ||
                          descController.text.isEmpty ||
                          budgetController.text.isEmpty) {
                        showThemedSnackBar(
                          context,
                          "Lütfen tüm alanları doldurun",
                          type: FeedbackType.warning,
                        );
                        return;
                      }

                      final budget = parseTlAmount(budgetController.text);
                      if (budget == null) {
                        showThemedSnackBar(
                          context,
                          'Geçerli bir fiyat giriniz',
                          type: FeedbackType.warning,
                        );
                        return;
                      }

                      Navigator.pop(context); // Dialogu kapat

                      // 1. İş oluştur
                      final currentUser = FirebaseAuth.instance.currentUser;
                      if (currentUser == null) return;

                      try {
                        final jobId = const Uuid().v4();
                        final scheduledTime = DateTime(
                          selectedDate!.year,
                          selectedDate!.month,
                          selectedDate!.day,
                          selectedTime!.hour,
                          selectedTime!.minute,
                        );

                        final newJob = JobCard(
                          id: jobId,
                          title: "Özel Teklif: ${descController.text}",
                          description: descController.text,
                          scheduledDate: scheduledTime,
                          priority: JobPriority.normal, // Varsayılan
                          customerId: currentUser.uid, // Required field
                          category: "Özel İstek", // String, not Map
                          createdAt: DateTime.now(), // Required field
                          location: "Kayıtlı Adres", // Required field
                          budgetMin:
                              budget, // Using budgetMin as 'price'
                          // Removed incorrect fields: urgent, priority (uses default), status (uses default)
                        );

                        // Firestore'a kaydet (basitçe jobs koleksiyonuna)
                        final firestoreService = ref.read(
                          firestoreServiceProvider,
                        );
                        // Not: createJob metodu firestoreService içinde olmalı veya doğrudan yazılmalı
                        await FirebaseFirestore.instance
                            .collection('jobs')
                            .doc(jobId)
                            .set(newJob.toMap());

                        // 2. Chat üzerinden teklif mesajı at
                        final senderModel = ref
                            .read(currentUserModelProvider)
                            .value;
                        final senderName =
                            senderModel?.abbreviatedPublicName ??
                            PublicDisplayName.fromLegacyDisplayName(
                              currentUser.displayName,
                            );
                        final receiverPublicName = PublicDisplayName.forUser(
                          await ref.read(
                            userByIdProvider(widget.receiverId).future,
                          ),
                          fallback:
                              widget.receiverName ??
                              PublicDisplayName.providerFallback,
                        );
                        await firestoreService.sendMessage(
                          senderId: currentUser.uid,
                          receiverId: widget.receiverId,
                          text:
                              "📋 **Özel Teklif:** ${descController.text}\n💰 Bütçe: ${budgetController.text} TL\n📅 Tarih: ${selectedDate!.day}/${selectedDate!.month}/${selectedDate!.year}",
                          jobId: jobId,
                          senderName: senderName,
                          receiverName: receiverPublicName,
                        );

                        showThemedSnackBar(
                          context,
                          "Teklif gönderildi!",
                          type: FeedbackType.success,
                        );
                      } catch (e) {
                        showThemedSnackBar(
                          context,
                          "Hata: $e",
                          type: FeedbackType.error,
                        );
                      }
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.accentMustard,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: Text(
                      "Teklifi Gönder",
                      style: TextStyle(
                        color: AppTheme.backgroundOlive,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final currentUser = FirebaseAuth.instance.currentUser;
    if (currentUser == null) {
      return const Scaffold(body: Center(child: Text('Giriş yapmalısınız')));
    }

    final chatId = MessageModel.generateChatId(
      currentUser.uid,
      widget.receiverId,
    );
    final receiverAsync = ref.watch(userByIdProvider(widget.receiverId));
    final messagesAsync = ref.watch(chatMessagesProvider(chatId));

    // Mesajları okundu olarak işaretle (sayfa açıldığında)
    ref
        .read(firestoreServiceProvider)
        .markMessagesAsRead(currentUser.uid, widget.receiverId);

    return Scaffold(
      backgroundColor: AppTheme.backgroundOlive,
      appBar: CleanzaWorkspaceAppBar(
        actions: [
          // FAVORİ BUTONU
          IconButton(
            onPressed: _toggleFavorite,
            icon: Icon(
              _isFavorite ? Icons.favorite : Icons.favorite_border,
              color: _isFavorite ? Colors.red : AppTheme.textCream,
            ),
          ),
          // SEÇENEKLER MENÜSÜ (Opsiyonel)
          PopupMenuButton<String>(
            onSelected: (value) async {
              final integrity = CustomerIntegrityService();
              if (value == 'report') {
                if (!context.mounted) return;
                showThemedSnackBar(
                  context,
                  'Şikâyet kaydı oluşturuluyor…',
                  type: FeedbackType.info,
                );
                try {
                  final chatId = [currentUser.uid, widget.receiverId]..sort();
                  final snap = await FirebaseFirestore.instance
                      .collection('messages')
                      .where('chatId', isEqualTo: chatId.join('_'))
                      .orderBy('timestamp', descending: true)
                      .limit(1)
                      .get();
                  if (snap.docs.isEmpty) {
                    if (context.mounted) {
                      showThemedSnackBar(
                        context,
                        'Bildirilecek mesaj bulunamadı.',
                        type: FeedbackType.error,
                      );
                    }
                    return;
                  }
                  await integrity.reportMessage(
                    messageId: snap.docs.first.id,
                    reason: 'user_report',
                    severity: 'medium',
                  );
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      'Şikâyetiniz alındı.',
                      type: FeedbackType.success,
                    );
                  }
                } catch (e) {
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      'Şikâyet gönderilemedi: $e',
                      type: FeedbackType.error,
                    );
                  }
                }
              } else if (value == 'block') {
                try {
                  await integrity.blockParticipant(widget.receiverId);
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      'Kullanıcı engellendi.',
                      type: FeedbackType.success,
                    );
                  }
                } catch (e) {
                  if (context.mounted) {
                    showThemedSnackBar(
                      context,
                      'Engelleme başarısız: $e',
                      type: FeedbackType.error,
                    );
                  }
                }
              }
            },
            itemBuilder: (context) => [
              const PopupMenuItem(
                value: 'report',
                child: Text('Mesajı Bildir'),
              ),
              const PopupMenuItem(
                value: 'block',
                child: Text('Kullanıcıyı Engelle'),
              ),
            ],
          ),
        ],
        titleWidget: receiverAsync.when(
          data: (receiver) {
            final receiverPublicName = PublicDisplayName.forUser(
              receiver,
              fallback:
                  widget.receiverName ?? PublicDisplayName.providerFallback,
            );
            return Row(
              children: [
                CircleAvatar(
                  backgroundColor: AppTheme.surfaceOlive,
                  backgroundImage: receiver?.photoUrl != null
                      ? NetworkImage(receiver!.photoUrl!)
                      : null,
                  child: receiver?.photoUrl == null
                      ? Text(
                          receiverPublicName.isNotEmpty
                              ? receiverPublicName[0]
                              : 'U',
                          style: TextStyle(color: AppTheme.textCream),
                        )
                      : null,
                ),
                SizedBox(width: 10.w),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      receiverPublicName,
                      style: TextStyle(
                        color: AppTheme.textCream,
                        fontSize: 16,
                      ),
                    ),
                    const Text(
                      "Çevrimiçi",
                      style: TextStyle(color: Colors.green, fontSize: 12),
                    ),
                  ],
                ),
              ],
            );
          },
          loading: () => Row(
            children: [
              CircleAvatar(
                backgroundColor: AppTheme.surfaceOlive,
                child: Text(
                  (widget.receiverName ?? 'U')[0],
                  style: TextStyle(color: AppTheme.textCream),
                ),
              ),
              SizedBox(width: 10.w),
              Text(
                widget.receiverName ?? 'Yükleniyor...',
                style: TextStyle(color: AppTheme.textCream, fontSize: 16),
              ),
            ],
          ),
          error: (_, __) => Row(
            children: [
              CircleAvatar(
                backgroundColor: AppTheme.surfaceOlive,
                child: Text(
                  (widget.receiverName ?? 'U')[0],
                  style: TextStyle(color: AppTheme.textCream),
                ),
              ),
              SizedBox(width: 10.w),
              Text(
                widget.receiverName ?? 'Kullanıcı',
                style: TextStyle(color: AppTheme.textCream, fontSize: 16),
              ),
            ],
          ),
        ),
      ),
      body: Column(
        children: [
          // MESAJ LİSTESİ
          Expanded(
            child: messagesAsync.when(
              data: (messages) {
                if (messages.isEmpty) {
                  return Center(
                    child: Text(
                      "Henüz mesaj yok",
                      style: TextStyle(
                        color: AppTheme.textCream.withOpacity(0.5),
                      ),
                    ),
                  );
                }

                // Scroll to bottom when new messages arrive
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (_scrollController.hasClients) {
                    _scrollController.jumpTo(
                      _scrollController.position.maxScrollExtent,
                    );
                  }
                });

                return ListView.builder(
                  controller: _scrollController,
                  padding: EdgeInsets.all(16.w),
                  itemCount: messages.length,
                  itemBuilder: (context, index) {
                    final msg = messages[index];
                    final isMe = msg.senderId == currentUser.uid;
                    final time =
                        '${msg.timestamp.hour.toString().padLeft(2, '0')}:${msg.timestamp.minute.toString().padLeft(2, '0')}';
                    return _buildMessageBubble(msg.text, isMe, time);
                  },
                );
              },
              loading: () => Center(child: CircularProgressIndicator()),
              error: (err, stack) =>
                  Center(child: Text('Mesajlar yüklenemedi: $err')),
            ),
          ),

          // MESAJ YAZMA ALANI
          const Padding(
            padding: EdgeInsets.fromLTRB(12, 0, 12, 4),
            child: ContextualConductWarningBanner(
              placement: ConductWarningPlacement.chatMessages,
              dense: true,
            ),
          ),
          Container(
            padding: EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            color: AppTheme.surfaceOlive,
            child: SafeArea(
              child: Row(
                children: [
                  IconButton(
                    onPressed: _showOfferDialog, // TEKLİF BUTONU BAĞLANDI
                    icon: Icon(
                      Icons.add_circle,
                      color: AppTheme.accentMustard,
                      size: 28,
                    ),
                    tooltip: "Teklif Gönder",
                  ),
                  Expanded(
                    child: TextField(
                      controller: _messageController,

                      style: TextStyle(color: AppTheme.textCream),
                      decoration: InputDecoration(
                        hintText: "Mesaj yazın...",
                        hintStyle: TextStyle(
                          color: AppTheme.textCream.withOpacity(0.6),
                        ),
                        filled: true,
                        fillColor: AppTheme.surfaceOlive,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(24),
                          borderSide: BorderSide(
                            color: AppTheme.secondaryGrey.withOpacity(0.2),
                          ),
                        ),
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 20,
                          vertical: 10,
                        ),
                      ),
                    ),
                  ),
                  SizedBox(width: 8.w),
                  CircleAvatar(
                    backgroundColor: AppTheme.accentMustard,
                    child: IconButton(
                      icon: Icon(
                        Icons.send,
                        color: AppTheme.backgroundOlive,
                        size: 20,
                      ),
                      onPressed: _sendMessage,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildMessageBubble(String message, bool isMe, String time) {
    return Align(
      alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.of(context).size.width * 0.75,
        ),
        decoration: BoxDecoration(
          color: isMe ? AppTheme.accentMustard : AppTheme.surfaceOlive,
          borderRadius: BorderRadius.only(
            topLeft: const Radius.circular(16),
            topRight: const Radius.circular(16),
            bottomLeft: isMe ? const Radius.circular(16) : Radius.zero,
            bottomRight: isMe ? Radius.zero : const Radius.circular(16),
          ),
          boxShadow: [
            BoxShadow(
              color: AppTheme.backgroundOlive.withOpacity(0.2),
              blurRadius: 5,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Text(
              message,
              style: TextStyle(
                color: isMe ? AppTheme.backgroundOlive : AppTheme.textCream,
                fontSize: 15,
              ),
            ),
            SizedBox(height: 4.h),
            Text(
              time,
              style: TextStyle(
                color: isMe
                    ? AppTheme.backgroundOlive.withOpacity(0.7)
                    : AppTheme.textCream.withOpacity(0.7),
                fontSize: 10,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
