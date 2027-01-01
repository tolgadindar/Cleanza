/**
 * Every document of a query, page by page. A bare `.limit(300)` returns the same
 * 300 on each run, so anyone behind them is never followed up.
 */
import * as admin from 'firebase-admin';

type Query = FirebaseFirestore.Query;
type Doc = FirebaseFirestore.QueryDocumentSnapshot;

const PAGE_SIZE = 300;

/** For a query that already has its own order. */
export async function readPages(ordered: Query, pageSize: number = PAGE_SIZE): Promise<Doc[]> {
  const docs: Doc[] = [];
  let page = await ordered.limit(pageSize).get();
  docs.push(...page.docs);
  while (page.docs.length === pageSize) {
    page = await ordered.startAfter(page.docs[page.docs.length - 1]).limit(pageSize).get();
    docs.push(...page.docs);
  }
  return docs;
}

/** For equality filters only: together with the id order they need no composite index. */
export async function allDocs(query: Query, pageSize: number = PAGE_SIZE): Promise<Doc[]> {
  return readPages(query.orderBy(admin.firestore.FieldPath.documentId()), pageSize);
}
