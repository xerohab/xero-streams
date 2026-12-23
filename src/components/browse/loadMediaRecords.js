/** Read every hierarchy page; a full 2,000-record batch is not the end of the catalog. */
export default async function loadMediaRecords(entity, sort = "-created_date", pageSize = 2000) {
  const records = [];
  if (!Number.isSafeInteger(pageSize) || pageSize <= 0) throw new Error("Invalid catalogue page size");
  const seen = new Set();
  for (let offset = 0; offset <= 500000; offset += pageSize) {
    const page = await entity.list(sort, pageSize, offset);
    if (!Array.isArray(page) || page.length > pageSize) throw new Error("Invalid catalogue page");
    const before = records.length;
    for (const record of page) {
      if (!record?.id) throw new Error("Invalid catalogue record");
      if (seen.has(record.id)) continue;
      seen.add(record.id);
      records.push(record);
    }
    if (page.length < pageSize) return records;
    if (records.length === before) throw new Error("Repeated or invalid catalogue page");
  }
  throw new Error("Catalogue page limit exceeded");
}
export function mediaCatalogueQuery(client, kind, kidsProfileId, pending = false) {
  if (pending) return { queryKey: ["profile_pending_catalogue", kind], enabled: false, queryFn: async () => [] };
  const entity = kind === "videos" ? client.entities.Video : client.entities.Series;
  if (!kidsProfileId) {
    return {
      queryKey: ["cinema_catalog", kind],
      queryFn: async () => (await loadMediaRecords(entity, "-id", kind === "videos" ? 2000 : 1000)).filter(row => !row.duplicate_of),
    };
  }
  return {
    queryKey: ["kids_catalogue", kidsProfileId, kind],
    queryFn: async () => {
      const rows = [];
      const seen = new Set();
      for (let offset = 0; offset <= 500000; offset += 500) {
        const { data } = await client.functions.invoke("profilePlayback", {
          action: "catalogue", profile_id: kidsProfileId, kind, offset,
        });
        if (!Array.isArray(data?.rows) || data.rows.length > 500) throw new Error("Invalid catalogue page");
        for (const row of data.rows) {
          if (!row?.id || seen.has(row.id)) throw new Error('Repeated or invalid Kids catalogue record');
          seen.add(row.id);
          rows.push(row);
        }
        if (data.next === null) return rows;
        if (data.next !== offset + 500) throw new Error("Invalid catalogue offset");
      }
      throw new Error("Catalogue page limit exceeded");
    },
  };
}

/** Page only matching records with a stable unique sort; never scan unrelated titles. */
export async function loadFilteredRecords(entity, query, pageSize = 1000) {
  const result = [], seen = new Set();
  for (let offset = 0; ; offset += pageSize) {
    const page = await entity.filter(query, "-id", pageSize, offset);
    if (!Array.isArray(page) || page.length > pageSize) throw new Error("Invalid filtered catalogue page");
    const before = result.length;
    for (const row of page) {
      if (!row?.id) throw new Error("Invalid catalogue record");
      if (!seen.has(row.id)) { seen.add(row.id); result.push(row); }
    }
    if (page.length < pageSize) return result;
    if (result.length === before) throw new Error("Repeated filtered catalogue page");
  }
}

/** Limit filter size even on large multi-level franchises; de-duplicate overlapping paths. */
export async function loadScopedRecords(entity, groups, batchSize = 60) {
  const unique = new Map();
  for (const [field, values] of Object.entries(groups)) {
    const ids = [...new Set(values.filter(Boolean))];
    for (let i = 0; i < ids.length; i += batchSize) {
      const rows = await loadFilteredRecords(entity, {[field]: {$in: ids.slice(i, i + batchSize)}});
      for (const row of rows) unique.set(row.id, row);
    }
  }
  return [...unique.values()];
}
