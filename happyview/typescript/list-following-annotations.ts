import http from 'happyview.http';

const indexerUrl = '__ANNOTATION_INDEXER_URL__';

export default async function handle(
  input: { limit?: string | number; cursor?: string },
  ctx: { caller_did?: string },
) {
  if (!ctx.caller_did) return { records: [] };
  const limit = input.limit === undefined ? 20 : Number(input.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error('Invalid limit');
  }
  if (
    input.cursor !== undefined &&
    (typeof input.cursor !== 'string' || input.cursor.length > 4096)
  ) {
    throw new Error('Invalid cursor');
  }
  const response = await http.post(`${indexerUrl}/annotations/following`, {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      callerDid: ctx.caller_did,
      limit,
      cursor: input.cursor,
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
  return {
    records: result.records,
    ...('cursor' in result ? { cursor: result.cursor } : {}),
  };
}
