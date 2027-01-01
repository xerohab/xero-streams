import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";

const CATALOGUE = "https://api.framextv.app/api/live/channels";
const PER_PAGE = 48;
const CATEGORIES = new Set(["Entertainment", "News", "Sports", "Movies", "Documentary", "Kids", "Other"]);
const validCountry = /^(?:[A-Z]{2}|INTL)$/;
const validId = /^[a-zA-Z0-9_-]{1,120}$/;
const musicTitle = /\b(?:music|totalmusic|MTV|NOW\s+(?:\d{2}s|Rock|Music)|clubbing\s*TV|music\s*(?:channel|network|TV))\b/i;

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

function canonicalCatalogueRedirect(location, current, original) {
  if (!location) return {error:"The redirect destination was not available.", code:"redirect_no_location"};
  let target;
  try { target = new URL(location, current); }
  catch { return {error:"The catalogue supplied an invalid redirect destination.", code:"redirect_invalid"}; }
  const expected = new URL(original);
  if (target.origin !== expected.origin || target.username || target.password) {
    return {error:"The catalogue redirected to a different origin (" + target.origin + ").", code:"redirect_other_origin"};
  }
  if (target.hash || !["/api/live/channels","/api/live/channels/"].includes(target.pathname)) {
    return {error:"The catalogue redirected to a different route on its own host.", code:"redirect_other_route"};
  }
  const keys = ["country","page","perPage"];
  if (Array.from(target.searchParams.keys()).length !== keys.length ||
      keys.some(key => target.searchParams.getAll(key).length !== 1 || target.searchParams.get(key) !== expected.searchParams.get(key))) {
    return {error:"The catalogue redirect changed the selected page or query parameters.", code:"redirect_query_changed"};
  }
  return {url:target.href};
}

function convert(data, requestedPage) {
  const p = data?.pager;
  if (data?.success !== true || data?.country !== "ALL" || !p ||
      p.page !== requestedPage || p.perPage !== PER_PAGE || !Number.isInteger(p.totalCount) ||
      p.totalCount < 1 || !Number.isInteger(p.totalPages) || p.totalPages < requestedPage ||
      p.totalPages > 1000 || typeof p.hasMore !== "boolean" || p.hasMore !== (requestedPage < p.totalPages) ||
      !Array.isArray(data.channels) || data.channels.length > PER_PAGE || !data.channels.length) {
    throw new Error("Unexpected catalogue response; no channels added.");
  }
  const rows = [], seen = new Set(), examples = [];
  let excluded = 0, invalid = 0, duplicates = 0;
  for (const item of data.channels) {
    const {title, countryCode: country, channelId: cid, category, sourceKind, streamCount} = item || {};
    if (/music/i.test(String(category || "")) || musicTitle.test(String(title || "")) || /event/i.test(String(sourceKind || ""))) {
      excluded++; continue;
    }
    const clean = typeof title === "string" ? title.trim() : "";
    const slug = clean.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!clean || clean.length > 200 || !slug || slug.length > 181 ||
        typeof country !== "string" || !validCountry.test(country) ||
        typeof cid !== "string" || !validId.test(cid) ||
        !Number.isInteger(streamCount) || streamCount < 1) {
      invalid++;
      if (examples.length < 5) examples.push(clean.slice(0, 100) || "(missing title)");
      continue;
    }
    const key = country + ":" + cid;
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);
    const query = new URLSearchParams({country, cid}).toString();
    const path = slug + "?" + query;
    rows.push({title:clean, provider:"framextv", provider_key:key, country,
      category:CATEGORIES.has(category) ? category : "Other",
      watch_url:"https://framextv.app/live/" + path,
      embed_url:"https://framextv.app/embed/live/" + path, is_active:true});
  }
  return {rows, excluded, invalid, duplicates, examples, pager:p, read:data.channels.length};
}

async function existingKeys(entity, keys) {
  if (!keys.length) return new Set();
  const result = await entity.filter({provider_key:{$in:keys}}, {limit:100});
  if (!Array.isArray(result?.items) || result.has_more === true) throw new Error("Unable to safely check existing channels; retry this page.");
  return new Set(result.items.map(row => row.provider_key));
}

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return Response.json({error:"Method not allowed."}, {status:405});
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(e => e.status === 401 ? null : Promise.reject(e));
    if (!user || user.role !== "admin") return Response.json({error:"Admin access required."}, {status:403});
    const body = await req.json().catch(() => null);
    const page = body?.page, mode = body?.mode;
    if (!Number.isInteger(page) || page < 1 || page > 1000 || !["preview","import"].includes(mode)) {
      return Response.json({error:"Supply a valid page and preview or import mode."}, {status:400});
    }
    const url = CATALOGUE + "?" + new URLSearchParams({country:"ALL", page:String(page), perPage:String(PER_PAGE)});
    let response, data, stage = "fetch";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      let current = url, followed = 0;
      const visited = new Set([current]);
      while (true) {
        response = await fetch(current, {headers:{Accept:"application/json"}, redirect:"manual", signal:controller.signal});
        if (!REDIRECT_STATUS.has(response.status) && response.type !== "opaqueredirect") break;
        const destination = canonicalCatalogueRedirect(response.headers.get("location"), current, url);
        if (!destination.url || followed >= 2 || visited.has(destination.url)) {
          const code = destination.code || (visited.has(destination.url) ? "redirect_loop" : "redirect_limit");
          const reason = destination.error || (code === "redirect_loop" ? "The catalogue redirected in a loop." : "The catalogue exceeded two canonical redirects.");
          console.warn("Live catalogue redirect stopped", JSON.stringify({page, code, http:response.status, followed}));
          return Response.json({error:reason+" Import paused; no records changed on this page.",
            stage:"redirect", code, upstreamStatus:response.status}, {status:502});
        }
        // Only a canonical HTTPS redirect on the same origin, same API route and exact query is allowed.
        current = destination.url;
        visited.add(current);
        followed++;
      }
      if (!response.ok) {
        console.warn("Live catalogue upstream HTTP", response.status, "page", page);
        return Response.json({error:"Catalogue request returned HTTP " + response.status + ". Import paused; no records changed on this page.",
          upstreamStatus:response.status, stage:"http"}, {status:response.status === 429 ? 429 : 502});
      }
      stage = "body";
      const length = Number(response.headers.get("content-length") || 0);
      if (length > 1500000) throw new Error("Oversized catalogue page");
      const content = await response.text();
      if (content.length > 1500000) throw new Error("Oversized catalogue page");
      stage = "json";
      data = JSON.parse(content);
    } catch (error) {
      const detail = String(error?.message || "");
      let reason = "The catalogue could not be reached from the server.";
      let code = "network";
      if (controller.signal.aborted || error?.name === "TimeoutError" || error?.name === "AbortError") {
        reason = "The catalogue request timed out."; code = "timeout";
      } else if (stage === "json") {
        reason = "The catalogue returned HTTP " + (response?.status || 200) + " but its response was not valid JSON."; code = "not_json";
      } else if (/oversized/i.test(detail)) {
        reason = "The catalogue page exceeded the safe response size."; code = "size";
      } else if (/redirect/i.test(detail)) {
        reason = "The catalogue redirected the request; the importer did not follow it."; code = "redirect";
      } else if (/denied|blocked|not allowed|forbidden|unapproved|egress/i.test(detail)) {
        reason = "The catalogue request was rejected by the server or network policy."; code = "denied";
      } else if (stage === "body") {
        reason = "The catalogue response could not be read."; code = "body";
      }
      console.warn("Live catalogue request failed", JSON.stringify({page, stage, code, http:response?.status || null, errorName:String(error?.name || "Error").slice(0,80)}));
      return Response.json({error:reason+" Import paused; no records changed on this page.", stage, code}, {status:502});
    } finally { clearTimeout(timeout); }
    let parsed;
    try { parsed = convert(data, page); }
    catch (e) { return Response.json({error:e.message}, {status:502}); }
    const entity = base44.entities.LiveChannel; // Current admin's RLS, never service-role escalation.
    const existing = await existingKeys(entity, parsed.rows.map(r => r.provider_key));
    const fresh = parsed.rows.filter(row => !existing.has(row.provider_key));
    let added = 0;
    if (mode === "import" && fresh.length) {
      await entity.bulkCreate(fresh);
      const confirmed = await existingKeys(entity, fresh.map(r => r.provider_key));
      if (fresh.some(row => !confirmed.has(row.provider_key))) throw new Error("Insertion not fully confirmed; retry the same page to skip any already added.");
      added = fresh.length;
    }
    return Response.json({ok:true, mode, page, totalPages:parsed.pager.totalPages, totalCount:parsed.pager.totalCount,
      hasMore:parsed.pager.hasMore, read:parsed.read, eligible:parsed.rows.length, existing:parsed.rows.length-fresh.length,
      newCount:fresh.length, added, excluded:parsed.excluded, invalid:parsed.invalid, duplicates:parsed.duplicates,
      invalidExamples:parsed.examples, sample:mode === "preview" ? fresh.slice(0, 8).map(r=>({title:r.title,country:r.country,category:r.category})) : []});
  } catch (error) {
    return Response.json({error:"Import paused. No existing records are overwritten. Retry the same page to skip any records already inserted."}, {status:500});
  }
}
