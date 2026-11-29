/**
 * Mirrors lib/core/auth/guest_session_id.dart — same localStorage key and
 * UUID v4 format, so a browser that later opens the Flutter web build keeps
 * one continuous Cleanza Rehber conversation instead of starting a new guest.
 */
const STORAGE_KEY = "cleanza_guest_session_id";

// In-memory fallback for the rare case localStorage throws (private mode,
// blocked site data) — keeps the widget usable for this page view even
// though the id won't survive a reload.
let memoryFallback: string | null = null;

export function getGuestSessionId(): string {
  const generated = () => memoryFallback ?? (memoryFallback = crypto.randomUUID());
  if (typeof window === "undefined") return generated();
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;
    const fresh = crypto.randomUUID();
    window.localStorage.setItem(STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return generated();
  }
}
