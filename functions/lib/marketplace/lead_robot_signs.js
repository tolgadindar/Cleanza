"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isGoogleNetwork = isGoogleNetwork;
/**
 * Marks "Cleanza Halletsin" requests that look like Google Play's automatic
 * app checks (owner 2026-12-27). Those devices fill the form with a made-up
 * number that may belong to a stranger, so a marked request gets no automatic
 * SMS and no Elif call. It is still saved, the team is still told and the CRM
 * shows the mark: a person decides, a real customer is never dropped.
 *
 * The caller's network is the only sign used. All robot requests seen in
 * December came from the ranges below. The user agent is no sign (every
 * request of our Android app sends the same one).
 */
const node_net_1 = require("node:net");
/**
 * Google's own network, from https://www.gstatic.com/ipranges/goog.json
 * (2026-12-27). Google Cloud customer ranges are left out on purpose: VPN
 * services run there and real people use them.
 */
const GOOGLE_NETWORKS = [
    ['64.233.160.0', 19, 'ipv4'],
    ['66.102.0.0', 20, 'ipv4'],
    ['66.249.64.0', 19, 'ipv4'],
    ['72.14.192.0', 18, 'ipv4'],
    ['74.125.0.0', 16, 'ipv4'],
    ['108.177.0.0', 17, 'ipv4'],
    ['142.250.0.0', 15, 'ipv4'],
    ['172.217.0.0', 16, 'ipv4'],
    ['172.253.0.0', 16, 'ipv4'],
    ['173.194.0.0', 16, 'ipv4'],
    ['192.178.0.0', 15, 'ipv4'],
    ['209.85.128.0', 17, 'ipv4'],
    ['216.58.192.0', 19, 'ipv4'],
    ['216.239.32.0', 19, 'ipv4'],
    ['2001:4860::', 32, 'ipv6'],
    ['2404:6800::', 32, 'ipv6'],
    ['2607:f8b0::', 32, 'ipv6'],
    ['2800:3f0::', 32, 'ipv6'],
    ['2a00:1450::', 32, 'ipv6'],
    ['2c0f:fb50::', 32, 'ipv6'],
];
const googleNetworks = new node_net_1.BlockList();
for (const [address, prefix, family] of GOOGLE_NETWORKS) {
    googleNetworks.addSubnet(address, prefix, family);
}
/** False for an unknown or unreadable address: no sign means a normal request. */
function isGoogleNetwork(ip) {
    const address = (ip ?? '').replace(/^::ffff:(?=\d+\.)/i, '');
    const version = (0, node_net_1.isIP)(address);
    if (version === 0)
        return false;
    return googleNetworks.check(address, version === 6 ? 'ipv6' : 'ipv4');
}
