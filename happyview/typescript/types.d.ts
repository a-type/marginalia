declare module 'happyview.db' {
  interface RecordEnvelope {
    uri: string;
    cid: string | null;
    record: Record<string, unknown>;
  }

  interface RecordQuery {
    did: (value?: string) => RecordQuery;
    where: (field: string, operator: string, value: string) => RecordQuery;
    limit: (value: number) => RecordQuery;
    cursor: (value?: string) => RecordQuery;
    run: () => Promise<{ records: RecordEnvelope[]; cursor?: string }>;
  }

  const db: {
    records: (collection: string) => RecordQuery;
  };
  export default db;
}

declare module 'happyview.http' {
  const http: {
    post: (
      url: string,
      options: { headers: Record<string, string>; body: string },
    ) => Promise<{ status: number; body: string }>;
  };
  export default http;
}
