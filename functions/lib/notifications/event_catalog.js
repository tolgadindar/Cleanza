"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REMINDER_COPY = exports.EVENT_COPY = void 0;
exports.EVENT_COPY = {
    jobCreated: {
        title: 'İş talebiniz oluşturuldu',
        body: 'İş talebiniz başarıyla oluşturuldu. Uygun ustalara iletilecek.',
        emailSubject: 'Cleanza Company | İş talebiniz oluşturuldu',
        actionRoute: '/job_detail',
    },
    offerReceived: {
        title: 'Yeni teklif aldınız',
        body: 'İş talebinize yeni teklif geldi. Teklifleri inceleyip ustanızı seçin.',
        emailSubject: 'Cleanza Company | Yeni teklif aldınız',
        smsBody: 'Cleanza: İş talebinize yeni teklif geldi. Teklifi inceleyin: https://cleanza.com.tr/takip',
        actionRoute: '/job_detail',
    },
    offerAccepted: {
        title: 'Teklifiniz kabul edildi',
        body: 'Müşteri teklifinizi kabul etti. İş detaylarını kontrol edin.',
        emailSubject: 'Cleanza Company | Teklifiniz kabul edildi',
        smsBody: 'Cleanza: Teklifiniz kabul edildi. İş detaylarını kontrol ederek müşteriye zamanında dönüş yapın.',
        actionRoute: '/provider_job_detail',
    },
    jobInvitation: {
        title: 'Cleanza size bir iş teklifi açtı',
        body: 'Cleanza sizi bir işe davet etti. İşi inceleyip teklifinizi gönderin.',
        emailSubject: 'Cleanza Company | Size özel iş daveti',
        smsBody: 'Cleanza: Sizi bir işe davet ettik. Uygulamada işi inceleyip teklifinizi gönderin.',
        actionRoute: '/provider_job_detail',
    },
    messageReceived: {
        title: 'Yeni mesajınız var',
        body: 'Cleanza üzerinden yeni bir mesaj aldınız.',
        actionRoute: '/chat_detail',
    },
    paymentStatus: {
        title: 'Ödeme alındı',
        body: 'Ödeme tamamlandı. İş akışına devam edebilirsiniz.',
        emailSubject: 'Cleanza Company | Ödeme alındı',
        actionRoute: '/job_detail',
    },
    providerApplicationReceived: {
        title: 'Yeni usta başvurusu',
        body: 'Yeni bir usta başvurusu CRM inceleme kuyruğuna alındı.',
        actionRoute: '/crm/dashboard',
    },
    providerApplicationStatus: {
        title: 'Usta başvuru durumunuz güncellendi',
        body: 'Cleanza usta başvurunuzun durumu güncellendi.',
        emailSubject: 'Cleanza Company | Başvuru durumunuz güncellendi',
        actionRoute: '/provider_home',
    },
    jobStatusChanged: {
        title: 'İş durumu güncellendi',
        body: 'İşinizin durumu güncellendi.',
        emailSubject: 'Cleanza Company | İş durumu güncellendi',
        actionRoute: '/job_detail',
    },
    workProgressReminder: {
        title: 'İş kanıtlarınızı yüklemeyi unutmayın',
        body: 'Başlattığınız iş için başlangıç/bitiş fotoğraflarını yüklemeniz gerekiyor.',
        actionRoute: '/provider_job_detail',
    },
    completionReminder: {
        title: 'İşiniz onayınızı bekliyor',
        body: 'Ustanız işi bitirdiğini bildirdi. İşi kontrol edip uygulamadan onaylayın.',
        emailSubject: 'Cleanza Company | İşiniz onayınızı bekliyor',
        smsBody: 'Cleanza: Ustanız işi bitirdiğini bildirdi. Kontrol edip onaylayın: https://cleanza.com.tr/takip',
        actionRoute: '/job_detail',
    },
    reviewRequest: {
        title: 'Son işinizi değerlendirmek ister misiniz?',
        body: 'Deneyiminizi puanlayın; yorumunuz hem ustanıza hem de diğer müşterilere yol göstersin.',
        emailSubject: 'Cleanza Company | Son işinizi değerlendirin',
        actionRoute: '/job_detail',
    },
    providerBusinessTip: {
        title: 'Şirket açmayı düşünür müsün?',
        body: 'Şu an ödemelerin gider pusulasıyla yapılıyor. Şahıs şirketi açıp fatura ' +
            'kesersen KDV hesabı sende kalır ve işini büyütmek kolaylaşır. Karar ' +
            'vermeden önce mali müşavirinle görüş; hazır olduğunda şirket bilgilerini ' +
            'Vergi Ayarları\'ndan ekleyebilirsin.',
        actionRoute: '/provider_home',
    },
    financeProfileIncomplete: {
        title: 'Ödeme bilgilerinizi tamamlayın',
        body: 'Bir müşteri size ödeme yapmaya çalıştı ama vergi/IBAN bilginiz eksik ' +
            'olduğu için ödeme alınamadı. Kazancınızı almak için Vergi Ayarları ' +
            'ekranını tamamlayın.',
        emailSubject: 'Cleanza Company | Ödeme bilgilerinizi tamamlayın',
        smsBody: 'Cleanza: Bir müşteri size ödeme yapmaya çalıştı ama vergi/IBAN '
            + 'bilginiz eksik. Kazancınızı alabilmek için uygulamadan Vergi '
            + 'Ayarları\'nı tamamlayın.',
        // '/tax_settings' isn't a registered named route (TaxSettingsScreen is
        // only reachable via a direct MaterialPageRoute push from provider
        // earnings/profile) — point at the provider home instead so the tap
        // always lands somewhere real; the notification body already tells them
        // exactly where to go from there (Kazançlarım → Vergi Ayarları).
        actionRoute: '/provider-home',
    },
    providerOnboardingReminder: {
        title: 'Usta başvurunuza bir adım kaldı',
        body: 'Belgelerinizi yükleyip ekibimizin başvurunuzu incelemesini sağlayın — ' +
            'iş tekliflerini ancak belgeleriniz onaylandıktan sonra görebilirsiniz.',
        emailSubject: 'Cleanza Company | Usta başvurunuza bir adım kaldı',
        smsBody: 'Cleanza: Usta başvurunuza bir adım kaldı. Belgelerinizi yükleyin, '
            + 'ekibimiz hemen incelesin: https://cleanza-app-35ca2.web.app',
        actionRoute: '/provider_home',
    },
    customerOnboardingReminder: {
        title: 'İlk işinizi oluşturmaya ne dersiniz?',
        body: 'Cleanza\'da henüz bir iş talebi oluşturmadınız. İhtiyacınızı birkaç ' +
            'adımda anlatın, doğrulanmış ustalar size teklif versin.',
        emailSubject: 'Cleanza Company | İlk işinizi oluşturmaya ne dersiniz?',
        smsBody: 'Cleanza: Henüz bir iş talebi oluşturmadınız. İhtiyacınızı anlatın, '
            + 'doğrulanmış ustalar teklif versin: https://www.cleanza.com.tr',
        actionRoute: '/home',
    },
    providerOfferSuspended: {
        title: 'Teklif verme geçici olarak durduruldu',
        body: 'Başvurunuzu 8 gündür tamamlamadığınız için teklif verme özelliğiniz geçici olarak ' +
            'durduruldu. Eksik belgelerinizi yükleyin, ekibimiz incelesin ve yeniden açalım.',
        emailSubject: 'Cleanza Company | Teklif verme geçici olarak durduruldu',
        smsBody: 'Cleanza: Başvurunuzu tamamlamadığınız için teklif verme özelliğiniz durduruldu. ' +
            'Belgelerinizi yükleyin: https://cleanza-app-35ca2.web.app',
        actionRoute: '/provider_home',
    },
    customerSupportCaseReceived: {
        title: 'Destek talebiniz alındı',
        body: 'Destek talebiniz ekibimize ulaştı, en kısa sürede dönüş yapacağız.',
        emailSubject: 'Cleanza Company | Destek talebiniz alındı',
        smsBody: 'Cleanza: Destek talebiniz alındı, ekibimiz inceliyor ve en kısa sürede dönüş yapacağız.',
        actionRoute: '/support_case_detail',
    },
    marketing: {
        title: 'Cleanza',
        body: 'Cleanza duyurusu',
        isMarketing: true,
    },
    broadcastAnnouncement: {
        title: 'Cleanza',
        body: 'Cleanza duyurusu',
    },
};
exports.REMINDER_COPY = {
    offerReceived_step1: {
        eventKey: 'offerReceived',
        title: 'Teklifinizi incelemeyi unutmayın',
        body: 'İş talebinize gelen teklif sizi bekliyor.',
        smsBody: 'Cleanza: Yeni teklifiniz bekliyor. Uygun ustayı kaçırmadan şimdi inceleyin.',
        step: 1,
        delayMinutes: 15,
    },
    offerReceived_step2: {
        eventKey: 'offerReceived',
        title: 'Teklifiniz hâlâ bekliyor',
        body: 'İşiniz için gelen teklifi inceleyerek süreci hızlandırabilirsiniz.',
        smsBody: 'Cleanza: İşiniz için gelen teklif hâlâ bekliyor. Süreci hızlandırmak için teklifinizi inceleyin.',
        step: 2,
        delayMinutes: 120,
    },
    offerReceived_step3: {
        eventKey: 'offerReceived',
        title: 'İşinizi tamamlamak için teklifinizi seçin',
        body: 'Tekliflerinizi karşılaştırarak size uygun ustayı seçebilirsiniz.',
        smsBody: 'Cleanza: İşiniz beklemede. Tekliflerinizi karşılaştırıp en uygun ustayı seçebilirsiniz.',
        step: 3,
        delayMinutes: 24 * 60,
    },
    jobCreated_step1: {
        eventKey: 'jobCreated',
        title: 'İş talebiniz ustalara iletildi',
        body: 'Uygun ustalardan teklif geldiğinde sizi bilgilendireceğiz.',
        step: 1,
        delayMinutes: 120,
    },
    jobCreated_step2: {
        eventKey: 'jobCreated',
        title: 'İş talebiniz aktif',
        body: 'Talebiniz aktif. Uygun ustalarla eşleştiğinde teklif alacaksınız.',
        step: 2,
        delayMinutes: 24 * 60 + 60,
    },
    workStarted_step1: {
        eventKey: 'workProgressReminder',
        title: 'İş kanıtlarınızı yüklemeyi unutmayın',
        body: 'Başlattığınız iş için başlangıç/bitiş fotoğraflarını yüklemeyi unutmayın.',
        step: 1,
        delayMinutes: 120,
    },
    workCompleted_step1: {
        eventKey: 'completionReminder',
        title: 'İşiniz onayınızı bekliyor',
        body: 'Ustanız işi bitirdiğini bildirdi. İşi kontrol edip uygulamadan onaylayın.',
        smsBody: 'Cleanza: Ustanız işi bitirdiğini bildirdi. Kontrol edip onaylayın: https://cleanza.com.tr/takip',
        step: 1,
        delayMinutes: 60,
    },
    workCompleted_step2: {
        eventKey: 'completionReminder',
        title: 'İş onayınız hâlâ bekleniyor',
        body: 'Ustanız işi bitirdiğini bildirdi ama henüz onaylamadınız. Bir sorun varsa düzeltme isteyebilirsiniz.',
        smsBody: 'Cleanza: İşiniz hâlâ onayınızı bekliyor. Kontrol edip onaylayın veya düzeltme isteyin: https://cleanza.com.tr/takip',
        step: 2,
        delayMinutes: 24 * 60,
    },
};
