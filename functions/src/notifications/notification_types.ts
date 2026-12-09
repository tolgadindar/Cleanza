export type NotificationEventKey =
  | 'jobCreated'
  | 'offerReceived'
  | 'offerAccepted'
  /** Staff invited one usta to a "Cleanza Halletsin" job. */
  | 'jobInvitation'
  | 'jobStatusChanged'
  | 'messageReceived'
  | 'providerApplicationReceived'
  | 'providerApplicationStatus'
  | 'paymentStatus'
  | 'workProgressReminder'
  | 'completionReminder'
  | 'reviewRequest'
  | 'financeProfileIncomplete'
  | 'providerBusinessTip'
  | 'providerOnboardingReminder'
  | 'providerOfferSuspended'
  | 'customerOnboardingReminder'
  | 'customerSupportCaseReceived'
  | 'marketing'
  /** Non-commercial staff broadcast (holiday greeting, service-area notice,
   * outage/goodwill update) — no sales/discount/campaign content. Uses the
   * transactional consent bucket (always-on by default), not marketingSms/
   * marketingEmail, because it is not a "ticari elektronik ileti" under
   * 6563 sayılı Kanun. A staff member explicitly marks a campaign as
   * non-commercial per send (see sendBroadcastCampaignHandler); this is
   * never the default. */
  | 'broadcastAnnouncement';
