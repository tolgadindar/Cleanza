/// Canonical Project Desk queue keys — mirrors Functions `project_desk_core.ts`.
class ProjectDeskQueues {
  ProjectDeskQueues._();

  static const yeniInceleme = 'yeni_inceleme';
  static const bilgiBekleniyor = 'bilgi_bekleniyor';
  static const danismanaGonderildi = 'danismana_gonderildi';
  static const kesifBekleniyor = 'kesif_bekleniyor';
  static const teklifHazirlaniyor = 'teklif_hazirlaniyor';
  static const musteriOnayi = 'musteri_onayi';
  static const uygulamaPlanlaniyor = 'uygulama_planlaniyor';
  static const devamEdenProjeler = 'devam_eden_projeler';
  static const teslimGaranti = 'teslim_garanti';
  static const reddedilen = 'reddedilen';

  static const all = <String>[
    yeniInceleme,
    bilgiBekleniyor,
    danismanaGonderildi,
    kesifBekleniyor,
    teklifHazirlaniyor,
    musteriOnayi,
    uygulamaPlanlaniyor,
    devamEdenProjeler,
    teslimGaranti,
    reddedilen,
  ];

  static const labels = <String, String>{
    yeniInceleme: 'Yeni İnceleme',
    bilgiBekleniyor: 'Bilgi Bekleniyor',
    danismanaGonderildi: 'Danışmana Gönderildi',
    kesifBekleniyor: 'Keşif Bekleniyor',
    teklifHazirlaniyor: 'Teklif Hazırlanıyor',
    musteriOnayi: 'Müşteri Onayı',
    uygulamaPlanlaniyor: 'Uygulama Planlanıyor',
    devamEdenProjeler: 'Devam Eden Projeler',
    teslimGaranti: 'Teslim / Garanti',
    reddedilen: 'Reddedilen / Uygun Olmayan',
  };

  static String labelFor(String queue) => labels[queue] ?? queue;
}

const customerProjectDeskMessage =
    'Talebiniz Cleanza Proje Masası tarafından inceleniyor.';
