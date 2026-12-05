import db from 'happyview.db';

export default async function handle(input: { dids?: string }) {
  const dids = [...new Set((input.dids ?? '').split(',').filter(Boolean))];
  if (dids.some((did) => !/^did:[A-Za-z0-9.:-]+$/.test(did)))
    throw new Error('Invalid DID');
  if (dids.length > 100) throw new Error('At most 100 DIDs may be requested');
  const records: Record<string, unknown>[] = [];
  for (const did of dids) {
    const cursors = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await db
        .records('com.marginsbible.profile')
        .did(did)
        .limit(100)
        .cursor(cursor)
        .run();
      for (const { record, uri } of page.records) {
        const profile: Record<string, unknown> = {
          uri,
          handle: record.handle,
          createdAt: record.createdAt,
        };
        for (const field of ['displayName', 'avatar', 'description']) {
          if (typeof record[field] === 'string') profile[field] = record[field];
        }
        records.push(profile);
      }
      cursor = page.cursor;
      if (cursor && cursors.has(cursor))
        throw new Error('HappyView returned a repeated record cursor');
      if (cursor) cursors.add(cursor);
    } while (cursor);
  }
  return { records };
}
