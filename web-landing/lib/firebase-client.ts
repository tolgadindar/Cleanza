/**
 * Client-side Firebase init for the landing site — web config values copied
 * from lib/firebase_options.dart (web platform block). This is the public
 * Firebase Web API key, not a secret; safe to ship in client JS.
 */
import { initializeApp, getApps, getApp, type FirebaseApp } from "@firebase/app";
import { getFunctions, httpsCallable } from "@firebase/functions";
import { getGuestSessionId } from "./guest-session";

const firebaseConfig = {
  apiKey: "AIzaSyAvLbPJbceYMizNe9X0NKKZCsFpMhd04WI",
  appId: "1:257449390490:web:7d6bb2082820a0336f4a23",
  messagingSenderId: "257449390490",
  projectId: "cleanza-d4662",
  authDomain: "cleanza-d4662.firebaseapp.com",
  storageBucket: "cleanza-d4662.firebasestorage.app",
};

function app(): FirebaseApp {
  return getApps().length ? getApp() : initializeApp(firebaseConfig);
}

export type CleanzaRehberReply = { conversationId: string; reply: string };

export async function askCleanzaRehber(
  message: string,
  conversationId?: string,
): Promise<CleanzaRehberReply> {
  const functions = getFunctions(app());
  const call = httpsCallable<
    { message: string; guestSessionId: string; conversationId?: string },
    CleanzaRehberReply
  >(functions, "sendCleanzaRehberMessage");
  const result = await call({
    message,
    guestSessionId: getGuestSessionId(),
    ...(conversationId ? { conversationId } : {}),
  });
  return result.data;
}
