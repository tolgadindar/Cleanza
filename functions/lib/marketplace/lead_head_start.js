"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OWNER_DAY_END_HOUR = exports.OWNER_DAY_START_HOUR = exports.OWNER_HEAD_START_MS = void 0;
exports.elifNotBefore = elifNotBefore;
/**
 * Owner rule 2026-12-24: the owner phones new ad leads himself, 09:00-19:00
 * Istanbul. Elif is the backup, never the first caller: her first call to a
 * lead comes only after they have had 60 minutes of that time, and only if
 * nobody marked the lead as called. So a request sent overnight is rung by Elif
 * no earlier than 10:00.
 *
 * Replaces the 2026-12-10 rule "call every new usta at once". Used by
 * customer_lead_follow_up.ts, provider_lead_follow_up.ts and
 * provider_outreach_policy.ts. Pure: no I/O.
 */
exports.OWNER_HEAD_START_MS = 60 * 60000;
exports.OWNER_DAY_START_HOUR = 9;
exports.OWNER_DAY_END_HOUR = 19;
const HOUR_MS = 3600000;
const DAY_MS = 24 * HOUR_MS;
const ISTANBUL_OFFSET_MS = 3 * HOUR_MS; // Türkiye: UTC+3 all year
/** The moment the owner has had 60 minutes of their calling hours since `createdAtMs`. */
function elifNotBefore(createdAtMs) {
    const local = createdAtMs + ISTANBUL_OFFSET_MS;
    let midnight = Math.floor(local / DAY_MS) * DAY_MS - ISTANBUL_OFFSET_MS;
    let left = exports.OWNER_HEAD_START_MS;
    for (;;) {
        const start = Math.max(createdAtMs, midnight + exports.OWNER_DAY_START_HOUR * HOUR_MS);
        const usable = midnight + exports.OWNER_DAY_END_HOUR * HOUR_MS - start;
        if (usable >= left)
            return start + left;
        if (usable > 0)
            left -= usable;
        midnight += DAY_MS;
    }
}
