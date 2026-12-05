import db from 'happyview.db';

export default async function handle(input: {
  did?: string;
  limit?: string | number;
  cursor?: string;
}) {
  const limit = input.limit === undefined ? 100 : Number(input.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error('Invalid limit');
  const page = await db
    .records('com.marginsbible.profile')
    .did(input.did)
    .limit(limit)
    .cursor(input.cursor)
    .run();
  return {
    records: page.records.map(({ record, uri }) => ({ ...record, uri })),
    ...(page.cursor ? { cursor: page.cursor } : {}),
  };
}
