/**
 * Preload: force Google public DNS for Firebase CLI deploys when the
 * local router DNS fails to resolve cloudfunctions.googleapis.com (ENOTFOUND).
 * Usage: NODE_OPTIONS="-r <this-file>" firebase ...
 */
const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
  if (typeof dns.setDefaultResultOrder === 'function') {
    dns.setDefaultResultOrder('ipv4first');
  }
} catch (_) {}
