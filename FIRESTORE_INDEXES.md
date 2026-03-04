# Firestore Indexes Oluşturma Rehberi

Bu dosya, Firebase Console'da oluşturulması gereken tüm Firestore index'lerini içerir.

## Oluşturma Adımları

1. Firebase Console'a gidin: https://console.firebase.google.com
2. Projenizi seçin (cleanza-d4662)
3. Sol menüden **Firestore Database** > **Indexes** sekmesine gidin
4. **Create Index** butonuna tıklayın
5. Aşağıdaki index'leri tek tek oluşturun:

---

## 1. Categories Index

- **Collection ID**: `categories`
- **Fields to index**:
  - `order` (Ascending)

---

## 2. Jobs - Customer Jobs Index

- **Collection ID**: `jobs`
- **Fields to index**:
  - `customerId` (Ascending)
  - `createdAt` (Descending)
- **Query scope**: Collection

**Kullanım**: Müşterinin kendi işlerini listelerken kullanılır.

---

## 3. Jobs - Status Index

- **Collection ID**: `jobs`
- **Fields to index**:
  - `status` (Ascending)
  - `createdAt` (Descending)
- **Query scope**: Collection

**Kullanım**: Status'e göre işleri filtrelerken kullanılır.

---

## 4. Jobs - Category & Status Index

- **Collection ID**: `jobs`
- **Fields to index**:
  - `category` (Ascending)
  - `status` (Ascending)
  - `createdAt` (Descending)
- **Query scope**: Collection

**Kullanım**: Kategoriye göre işleri filtrelerken kullanılır.

---

## 5. Jobs - Priority & Status Index

- **Collection ID**: `jobs`
- **Fields to index**:
  - `priority` (Ascending)
  - `status` (Ascending)
  - `createdAt` (Descending)
- **Query scope**: Collection

**Kullanım**: Acil işleri filtrelerken kullanılır.

---

## 6. Offers - Job Offers Index

- **Collection ID**: `offers`
- **Fields to index**:
  - `jobId` (Ascending)
  - `createdAt` (Descending)
- **Query scope**: Collection

**Kullanım**: Bir iş için teklifleri listelerken kullanılır.

---

## 7. Offers - Provider Offers Index

- **Collection ID**: `offers`
- **Fields to index**:
  - `providerId` (Ascending)
  - `createdAt` (Descending)
- **Query scope**: Collection

**Kullanım**: Ustanın verdiği teklifleri listelerken kullanılır.

---

## 8. Messages - Chat Messages Index

- **Collection ID**: `messages`
- **Fields to index**:
  - `chatId` (Ascending)
  - `timestamp` (Ascending)
- **Query scope**: Collection

**Kullanım**: Bir sohbetin mesajlarını sıralı listelerken kullanılır.

---

## 9. Messages - Unread Messages Index

- **Collection ID**: `messages`
- **Fields to index**:
  - `receiverId` (Ascending)
  - `isRead` (Ascending)
- **Query scope**: Collection

**Kullanım**: Okunmamış mesajları sayarken kullanılır.

---

## 10. Chats - User Chats Index

- **Collection ID**: `chats`
- **Fields to index**:
  - `participants` (Array Contains)
  - `lastMessageTime` (Descending)
- **Query scope**: Collection

**Kullanım**: Kullanıcının sohbetlerini sıralı listelerken kullanılır.

**ÖNEMLİ**: `participants` için **Array Contains** seçeneğini kullanın!

---

## 11. Reviews - Provider Reviews Index

- **Collection ID**: `reviews`
- **Fields to index**:
  - `providerId` (Ascending)
  - `createdAt` (Descending)
- **Query scope**: Collection

**Kullanım**: Bir ustanın yorumlarını listelerken kullanılır.

---

## Index Oluşturma İpuçları

1. **Otomatik Oluşturma**: Uygulamayı çalıştırıp hata mesajındaki linki kullanarak otomatik oluşturabilirsiniz.

2. **Bekleme Süresi**: Index'lerin oluşturulması birkaç dakika sürebilir. Status'u kontrol edin.

3. **Build Status**: Index'ler **Building** durumundayken sorgular yavaş çalışabilir. **Enabled** olmasını bekleyin.

4. **Test**: Index'ler oluşturulduktan sonra uygulamayı yeniden çalıştırıp hataların gittiğini kontrol edin.

---

## Hata Mesajları

Eğer hata alırsanız, log çıktısındaki Firebase Console linkini kullanarak direkt index oluşturabilirsiniz.

Örnek hata mesajı:
```
The query requires an index. You can create it here: 
https://console.firebase.google.com/v1/r/project/cleanza-d4662/firestore/indexes?create_composite=...
```

Bu linke tıklayarak otomatik olarak index oluşturma formu açılır.

