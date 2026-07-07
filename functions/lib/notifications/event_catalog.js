"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REMINDER_COPY = exports.EVENT_COPY = void 0;
exports.EVENT_COPY = {
    jobCreated: {
        title: 'İş talebiniz oluşturuldu',
        body: 'İş talebiniz başarıyla oluşturuldu. Uygun ustalara iletilecek.',
        emailSubject: 'Cleanza | İş talebiniz oluşturuldu',
        actionRoute: '/job_detail',
    },
    offerReceived: {
        title: 'Yeni teklif aldınız',
        body: 'İş talebinize yeni bir teklif geldi. Teklifi inceleyerek uygun ustayı seçebilirsiniz.',
        emailSubject: 'Cleanza | Yeni teklif aldınız',
        smsBody: 'Cleanza: İş talebinize yeni teklif geldi. Uygun ustayı kaçırmadan teklifinizi inceleyin.',
        actionRoute: '/job_detail',
    },
    offerAccepted: {
        title: 'Teklifiniz kabul edildi',
        body: 'Müşteri teklifinizi kabul etti. İş detaylarını kontrol edin.',
        emailSubject: 'Cleanza | Teklifiniz kabul edildi',
        smsBody: 'Cleanza: Teklifiniz kabul edildi. İş detaylarını kontrol ederek müşteriye zamanında dönüş yapın.',
        actionRoute: '/job_detail',
    },
    messageReceived: {
        title: 'Yeni mesajınız var',
        body: 'Cleanza üzerinden yeni bir mesaj aldınız.',
        actionRoute: '/chat_detail',
    },
    paymentStatus: {
        title: 'Ödeme durumu güncellendi',
        body: 'Ödeme durumunuz güncellendi.',
        emailSubject: 'Cleanza | Ödeme durumu güncellendi',
        smsBody: 'Cleanza: Ödeme durumunuz güncellendi. Detaylar için uygulamayı açın.',
        actionRoute: '/job_detail',
    },
    providerApplicationStatus: {
        title: 'Usta başvuru durumunuz güncellendi',
        body: 'Cleanza usta başvurunuzun durumu güncellendi.',
        emailSubject: 'Cleanza | Başvuru durumunuz güncellendi',
        actionRoute: '/provider_home',
    },
    jobStatusChanged: {
        title: 'İş durumu güncellendi',
        body: 'İşinizin durumu güncellendi.',
        emailSubject: 'Cleanza | İş durumu güncellendi',
        actionRoute: '/job_detail',
    },
    marketing: {
        title: 'Cleanza',
        body: 'Cleanza duyurusu',
        isMarketing: true,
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
};
