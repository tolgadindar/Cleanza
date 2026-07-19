/// Part 3 team project execution statuses & constants.
class TeamProjectStatus {
  static const paymentPending = 'payment_pending';
  static const paymentReceived = 'payment_received';
  static const planningAssignments = 'planning_assignments';
  static const readyToStart = 'ready_to_start';
  static const inProgress = 'in_progress';
  static const milestoneCustomerApproval = 'milestone_customer_approval';
  static const correctionRequired = 'correction_required';
  static const finalCustomerApproval = 'final_customer_approval';
  static const completed = 'completed';
  static const cancelled = 'cancelled';
  static const disputed = 'disputed';
}

class TeamMilestoneStatus {
  static const waitingDependency = 'waiting_dependency';
  static const waitingAssignment = 'waiting_assignment';
  static const readyToStart = 'ready_to_start';
  static const inProgress = 'in_progress';
  static const waitingCustomerApproval = 'waiting_customer_approval';
  static const correctionRequired = 'correction_required';
  static const approved = 'approved';
  static const released = 'released';
  static const completed = 'completed';
  static const cancelled = 'cancelled';
}

class TeamAssignmentStatus {
  static const assigned = 'assigned';
  static const accepted = 'accepted';
  static const rejected = 'rejected';
  static const inProgress = 'in_progress';
  static const completed = 'completed';
  static const replaced = 'replaced';
  static const cancelled = 'cancelled';
}

class TeamEvidenceStage {
  static const before = 'before';
  static const during = 'during';
  static const after = 'after';
  static const risk = 'risk';
  static const measurement = 'measurement';
  static const correction = 'correction';
  static const final_ = 'final';
}

class TeamIssueStatus {
  static const open = 'open';
  static const teamResponseRequired = 'team_response_required';
  static const correctionInProgress = 'correction_in_progress';
  static const adminReview = 'admin_review';
  static const resolved = 'resolved';
  static const rejected = 'rejected';
}

class TeamConstants {
  static const actorTeam = 'supertest:team';
  static const actorCustomer = 'supertest:customer';
  static const actorTeamOwner = 'supertest:team_owner';
  static const actorTeamLeader = 'supertest:team_leader';
  static const actorTeamMember = 'supertest:team_member';
  static const superTestTeamName = 'Cleanza Süper Test Ekibi';
  static const minApprovedMembersForReview = 2;
  static const maxProviderTeamMemberships = 5;
  static const teamMembershipLimitMessage =
      'En fazla 5 ekipte aktif veya yedek üye olabilirsiniz.';
  static const parentPaymentPendingStatus =
      'team_offer_accepted_payment_pending';
  static const superTestOtp = '123456';
}

/// Re-export Part 2 statuses from same file for convenience.
class TeamStatus {
  static const draft = 'draft';
  static const pendingReview = 'pending_review';
  static const approved = 'approved';
  static const rejected = 'rejected';
  static const suspended = 'suspended';
  static const archived = 'archived';
}

class TeamMemberRole {
  static const owner = 'owner';
  static const manager = 'manager';
  static const leader = 'leader';
  static const member = 'member';
}

/// Roster role on a team (membership ≠ assignment).
class TeamRosterRole {
  static const leader = 'leader';
  static const activeMember = 'active_member';
  static const reserveMember = 'reserve_member';
}

class TeamRecruitmentStatus {
  static const recruitingActiveMembers = 'recruiting_active_members';
  static const recruitingReserveMembers = 'recruiting_reserve_members';
  static const recruitingBoth = 'recruiting_both';
  static const applicationsClosed = 'applications_closed';
}

class TeamMembershipAvailability {
  static const available = 'available';
  static const limited = 'limited';
  static const unavailable = 'unavailable';
}

class TeamMembershipStatus {
  static const invited = 'invited';
  static const pending = 'pending';
  static const active = 'active';
  static const left = 'left';
  static const removed = 'removed';
}

class TeamInvitationStatus {
  static const pending = 'pending';
  static const accepted = 'accepted';
  static const rejected = 'rejected';
  static const cancelled = 'cancelled';
  static const expired = 'expired';
}

class TeamPackageStatus {
  static const draft = 'draft';
  static const waitingEligibleTeams = 'waiting_eligible_teams';
  static const openForTeamOffers = 'open_for_team_offers';
  static const offerSelected = 'offer_selected';
  static const completed = 'completed';
  static const cancelled = 'cancelled';
  static const expired = 'expired';
}

class TeamOfferStatus {
  static const draft = 'draft';
  static const submitted = 'submitted';
  static const accepted = 'accepted';
  static const rejected = 'rejected';
  static const withdrawn = 'withdrawn';
  static const expired = 'expired';
}
