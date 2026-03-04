import 'package:flutter/material.dart';

import 'package:flutter_screenutil/flutter_screenutil.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/theme/app_theme.dart';
import '../features/auth/controller/firestore_provider.dart';

class ContractScreen extends StatelessWidget {
  const ContractScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: colorScheme.background,
        appBar: AppBar(
          title: const Text("Sözleşme ve Haklar"),
          backgroundColor: colorScheme.background,
          foregroundColor: colorScheme.onBackground,
          elevation: 0,
          bottom: const TabBar(
            indicatorColor: AppTheme.accentMustard,
            labelColor: AppTheme.accentMustard,
            unselectedLabelColor: Colors.grey,
            tabs: [
               Tab(text: "Müşteri Hakları"),
               Tab(text: "Usta Hakları"),
            ],
          ),
        ),
        body: TabBarView(
          children: [
             _buildUserRights(context),
             _buildProviderRights(context),
          ],
        ),
      ),
    );
  }

  Widget _buildUserRights(BuildContext context) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _sectionTitle("1. Güvenli Ödeme (Escrow)", context),
          _paragraph("Ödemeniz, iş tamamlanıp siz onay verene kadar Cleanza havuz hesabında güvenle saklanır. Usta işi teslim etmeden ödeme aktarılmaz.", context),
          
          _sectionTitle("2. Ücretsiz İptal Hakkı", context),
          _paragraph("Usta yola çıkmadan önce yapılan iptallerde ödemenizin tamamı iade edilir. Usta yola çıktıysa veya iş başladıysa belirli kesintiler uygulanabilir.", context),
          
          _sectionTitle("3. Yeniden Hizmet Garantisi", context),
          _paragraph("Hizmetten memnun kalmazsanız, durumu 24 saat içinde bildirmeniz halinde ücretsiz telafi hizmeti veya kısmi iade değerlendirmesi yapılır.", context),
          
          _sectionTitle("4. Kişisel Veri Gizliliği", context),
          _paragraph("Telefon numaranız ve açık adresiniz, yalnızca teklifi kabul ettiğiniz usta ile paylaşılır. Diğer durumlarda verileriniz gizli tutulur.", context),

          _sectionTitle("5. Zarar Tazmini", context),
          _paragraph("Hizmet sırasında meydana gelebilecek maddi hasarlar, hizmet sağlayıcının sorumluluğundadır. Cleanza, uyuşmazlık çözümünde hakem rolü üstlenir.", context),
        ],
      ),
    );
  }

  Widget _buildProviderRights(BuildContext context) {
    return SingleChildScrollView(
      padding: EdgeInsets.all(20.w),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
           _sectionTitle("1. Ödeme Garantisi", context),
          _paragraph("Müşteri ödemeyi yapmadan işe yönlendirilmezsiniz. İş tamamlandığında ve onaylandığında ödemeniz hesabınıza aktarılır.", context),
          
          _sectionTitle("2. İptal ve Bekleme Ücreti", context),
          _paragraph("Buluşma noktasına gittiğinizde müşteri kaynaklı iptal olursa veya 30 dakikadan fazla beklerseniz, yol ve zaman maliyetiniz karşılanır.", context),
          
          _sectionTitle("3. Çalışma Güvenliği", context),
          _paragraph("Riskli veya güvensiz bulduğunuz ortamlarda çalışmayı reddetme hakkınız saklıdır. Bu durumu kanıtladığınızda puanınız düşmez.", context),
          
          _sectionTitle("4. Haksız Yorum İtirazı", context),
          _paragraph("Gerçeği yansıtmayan veya hakaret içeren yorumlara itiraz etme hakkınız vardır. İncelenip uygun görülürse yorum kaldırılır.", context),

          _sectionTitle("5. Randevu Değişikliği", context),
          _paragraph("Acil durumlarda (hastalık, kaza vb.) randevuyu makul bir süre öncesinde müşteriye bildirerek erteleme hakkınız vardır.", context),
        ],
      ),
    );
  }

  Widget _sectionTitle(String text, BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(top: 16.h, bottom: 8.h),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 16,
          fontWeight: FontWeight.bold,
          color: AppTheme.textCream,
        ),
      ),
    );
  }

  Widget _paragraph(String text, BuildContext context) {
    return Text(
      text,
      style: TextStyle(
        color: AppTheme.textCream.withOpacity(0.85),
        height: 1.5,
        fontSize: 14,
      ),
    );
  }
}
