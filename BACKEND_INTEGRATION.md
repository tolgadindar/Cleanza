# 🔥 Backend Entegrasyonu - Cleanza

## ✅ Tamamlanan İşlemler

### 1. Firebase Initialization ✅
- `main.dart` içinde Firebase başlatıldı
- `ProviderScope` eklendi (Riverpod için)
- Hata yakalama mekanizması eklendi

### 2. Model Sınıfları ✅
- **UserModel**: Kullanıcı bilgileri (müşteri/usta)
- **JobCard**: İş ilanları ve detayları
- Her iki model de Firestore ile uyumlu (`toMap`, `fromMap`)

### 3. Auth Service ✅
- Email/Password ile kayıt
- Email/Password ile giriş
- Çıkış işlemi
- Şifre sıfırlama
- Kullanıcı profil güncelleme
- Türkçe hata mesajları

### 4. Firestore Service ✅
**İş İşlemleri:**
- Yeni iş oluşturma
- İş detayı getirme
- Müşteri işlerini listeleme
- Bekleyen işleri listeleme (usta için)
- Kategoriye göre iş filtreleme
- Acil işleri getirme
- Usta işlerini listeleme
- İş güncelleme/silme
- İş durumu güncelleme

**Kullanıcı İşlemleri:**
- Kullanıcı bilgilerini getirme/güncelleme
- Real-time kullanıcı dinleme
- Tüm ustaları listeleme
- Kategoriye göre usta filtreleme
- Usta puanı güncelleme

**Teklif İşlemleri:**
- Teklif gönderme
- İş için teklifleri listeleme
- Usta tekliflerini listeleme

### 5. Riverpod Providers ✅
- `authServiceProvider`: Auth service singleton
- `currentUserProvider`: Firebase User stream
- `currentUserModelProvider`: UserModel stream (Firestore'dan)
- `authControllerProvider`: Auth işlemleri için controller
- `firestoreServiceProvider`: Firestore service singleton
- Tüm iş ve kullanıcı provider'ları

---

## 📖 Kullanım Örnekleri

### Login Screen'de Kullanım

```dart
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../features/auth/controller/auth_provider.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key, required this.userType});
  final String userType;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  Future<void> _handleLogin() async {
    try {
      final authController = ref.read(authControllerProvider);
      final userModel = await authController.signIn(
        email: _emailController.text,
        password: _passwordController.text,
      );
      
      if (userModel != null) {
        // Giriş başarılı - Ana sayfaya yönlendir
        if (userModel.userType == 'customer') {
          Navigator.pushReplacement(
            context,
            MaterialPageRoute(builder: (_) => const HomeScreen()),
          );
        } else {
          Navigator.pushReplacement(
            context,
            MaterialPageRoute(builder: (_) => const ProviderHomeScreen()),
          );
        }
      }
    } catch (e) {
      // Hata göster
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString())),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    // UI kodu...
  }
}
```

### Register Screen'de Kullanım

```dart
Future<void> _handleRegister() async {
  try {
    final authController = ref.read(authControllerProvider);
    final userModel = await authController.signUp(
      email: _emailController.text,
      password: _passwordController.text,
      userType: widget.userType, // 'customer' veya 'provider'
      displayName: _nameController.text,
      phoneNumber: _phoneController.text,
    );
    
    if (userModel != null) {
      // Kayıt başarılı - Ana sayfaya yönlendir
      // ...
    }
  } catch (e) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(e.toString())),
    );
  }
}
```

### İşleri Listelemek (Müşteri)

```dart
class MyJobsScreen extends ConsumerWidget {
  const MyJobsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentUser = ref.watch(currentUserModelProvider);
    
    return currentUser.when(
      data: (user) {
        if (user == null) {
          return const Center(child: Text('Giriş yapmalısınız'));
        }
        
        final jobsAsync = ref.watch(customerJobsProvider(user.uid));
        
        return jobsAsync.when(
          data: (jobs) {
            return ListView.builder(
              itemCount: jobs.length,
              itemBuilder: (context, index) {
                final job = jobs[index];
                return ListTile(
                  title: Text(job.title),
                  subtitle: Text(job.description),
                  trailing: Text(job.budgetText),
                );
              },
            );
          },
          loading: () => const CircularProgressIndicator(),
          error: (err, stack) => Text('Hata: $err'),
        );
      },
      loading: () => const CircularProgressIndicator(),
      error: (err, stack) => Text('Hata: $err'),
    );
  }
}
```

### İşleri Listelemek (Usta)

```dart
class ProviderHomeScreen extends ConsumerWidget {
  const ProviderHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Bekleyen işleri getir
    final pendingJobsAsync = ref.watch(pendingJobsProvider);
    
    return pendingJobsAsync.when(
      data: (jobs) {
        return ListView.builder(
          itemCount: jobs.length,
          itemBuilder: (context, index) {
            final job = jobs[index];
            return JobCard(
              job: job,
              onTap: () {
                // İş detayına git
              },
            );
          },
        );
      },
      loading: () => const CircularProgressIndicator(),
      error: (err, stack) => Text('Hata: $err'),
    );
  }
}
```

### Yeni İş Oluşturma

```dart
Future<void> _createJob() async {
  final currentUser = ref.read(currentUserModelProvider).value;
  if (currentUser == null) return;

  final firestoreService = ref.read(firestoreServiceProvider);
  
  final newJob = JobCard(
    id: '', // Firestore otomatik ID oluşturacak
    customerId: currentUser.uid,
    title: _titleController.text,
    description: _descriptionController.text,
    category: _selectedCategory,
    location: _locationController.text,
    priority: _isUrgent ? JobPriority.urgent : JobPriority.normal,
    budgetMin: double.tryParse(_budgetMinController.text),
    budgetMax: double.tryParse(_budgetMaxController.text),
    createdAt: DateTime.now(),
  );

  try {
    final jobId = await firestoreService.createJob(newJob);
    // Başarılı - Ana sayfaya dön
    Navigator.pop(context);
  } catch (e) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Hata: $e')),
    );
  }
}
```

---

## 🔧 Firebase Console Kurulumu

1. Firebase Console'a git: https://console.firebase.google.com
2. Yeni proje oluştur veya mevcut projeyi seç
3. Android uygulaması ekle:
   - Package name: `com.birtakimyazilim.cleanza`
   - `google-services.json` dosyasını indir
   - `android/app/` klasörüne kopyala
4. iOS uygulaması ekle (opsiyonel):
   - Bundle ID: `com.birtakimyazilim.cleanza`
   - `GoogleService-Info.plist` dosyasını indir
   - `ios/Runner/` klasörüne kopyala
5. Firestore Database oluştur:
   - Test mode ile başla (geliştirme için)
   - Rules'ı güncelle (güvenlik için)

---

## 🔒 Firestore Security Rules (Örnek)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Users collection
    match /users/{userId} {
      allow read: if request.auth != null;
      allow write: if request.auth != null && request.auth.uid == userId;
    }
    
    // Jobs collection
    match /jobs/{jobId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
      allow update: if request.auth != null && 
        (resource.data.customerId == request.auth.uid || 
         resource.data.providerId == request.auth.uid);
      allow delete: if request.auth != null && 
        resource.data.customerId == request.auth.uid;
    }
    
    // Offers collection
    match /offers/{offerId} {
      allow read: if request.auth != null;
      allow create: if request.auth != null;
      allow update: if request.auth != null && 
        resource.data.providerId == request.auth.uid;
    }
  }
}
```

---

## 📝 Sonraki Adımlar

1. ✅ Firebase projesini oluştur
2. ✅ `google-services.json` ve `GoogleService-Info.plist` dosyalarını ekle
3. ✅ Firestore database'i oluştur
4. ✅ Security rules'ı yapılandır
5. ✅ Login/Register ekranlarını provider'larla entegre et
6. ✅ İş listeleme ekranlarını provider'larla entegre et
7. ⏭️ Google Sign In ekle (isteğe bağlı)
8. ⏭️ Push notification ekle
9. ⏭️ Image upload (Firebase Storage)

---

## 🐛 Sorun Giderme

### Firebase initialization hatası
- `google-services.json` dosyasının doğru yerde olduğundan emin ol
- Android build.gradle dosyasında Firebase plugin'inin eklendiğini kontrol et

### Auth hatası
- Firebase Console'da Authentication'ın etkin olduğunu kontrol et
- Email/Password provider'ının etkin olduğunu kontrol et

### Firestore hatası
- Firestore database'in oluşturulduğunu kontrol et
- Security rules'ın doğru olduğunu kontrol et
- İndekslerin gerekli yerlerde oluşturulduğunu kontrol et

