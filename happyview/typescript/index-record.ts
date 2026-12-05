import http from 'happyview.http';

const indexerUrl = '__ANNOTATION_INDEXER_URL__';

export default async function handle(input: {
  uri: string;
  collection: string;
  action: string;
  record: unknown;
}) {
  const response = await http.post(`${indexerUrl}/events`, {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (response.status !== 200) {
    throw new Error(
      `Annotation indexing failed (${response.status}): ${response.body}`,
    );
  }
  return true;
}
