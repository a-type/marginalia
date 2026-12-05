import http from 'happyview.http';

const indexerUrl = '__ANNOTATION_INDEXER_URL__';

export default async function handle(
  input: { bookId?: string; chapter?: string | number },
  ctx: { caller_did?: string },
) {
  if (!ctx.caller_did) return { records: [] };
  const chapter = Number(input.chapter);
  if (
    typeof input.bookId !== 'string' ||
    !input.bookId ||
    input.bookId.includes('/')
  ) {
    throw new Error('Invalid bookId');
  }
  if (!Number.isSafeInteger(chapter) || chapter < 1) {
    throw new Error('Invalid chapter');
  }
  const response = await http.post(`${indexerUrl}/annotations/chapter`, {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      callerDid: ctx.caller_did,
      bookId: input.bookId,
      chapter,
    }),
  });
  if (response.status !== 200) {
    throw new Error(
      `Annotation indexer query failed (${response.status}): ${response.body}`,
    );
  }
  const result: unknown = JSON.parse(response.body);
  if (
    !result ||
    typeof result !== 'object' ||
    !('records' in result) ||
    !Array.isArray(result.records)
  ) {
    throw new Error('Annotation indexer returned an invalid record page');
  }
  return { records: result.records };
}
