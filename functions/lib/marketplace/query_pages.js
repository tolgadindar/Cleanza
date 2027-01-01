"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.readPages = readPages;
exports.allDocs = allDocs;
/**
 * Every document of a query, page by page. A bare `.limit(300)` returns the same
 * 300 on each run, so anyone behind them is never followed up.
 */
const admin = __importStar(require("firebase-admin"));
const PAGE_SIZE = 300;
/** For a query that already has its own order. */
async function readPages(ordered, pageSize = PAGE_SIZE) {
    const docs = [];
    let page = await ordered.limit(pageSize).get();
    docs.push(...page.docs);
    while (page.docs.length === pageSize) {
        page = await ordered.startAfter(page.docs[page.docs.length - 1]).limit(pageSize).get();
        docs.push(...page.docs);
    }
    return docs;
}
/** For equality filters only: together with the id order they need no composite index. */
async function allDocs(query, pageSize = PAGE_SIZE) {
    return readPages(query.orderBy(admin.firestore.FieldPath.documentId()), pageSize);
}
