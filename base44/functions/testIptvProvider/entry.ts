import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { secrets } from "base44:runtime";

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Forbidden" }, { status: 403 });

    const username = secrets.get("IPTV_TRIAL_USERNAME");
    const password = secrets.get("IPTV_TRIAL_PASSWORD");
    const apiBase = secrets.get("IPTV_TRIAL_API_BASE");
    const epgBase = secrets.get("IPTV_TRIAL_EPG_BASE");
    if (!username || !password || !apiBase || !epgBase) {
      return Response.json({ error: "Trial provider secrets are incomplete" }, { status: 500 });
    }

    const apiUrl = new URL("/player_api.php", apiBase);
    apiUrl.searchParams.set("username", username);
    apiUrl.searchParams.set("password", password);
    const m3uUrl = new URL("/get.php", apiBase);
    m3uUrl.searchParams.set("username", username);
    m3uUrl.searchParams.set("password", password);
    m3uUrl.searchParams.set("type", "m3u_plus");
    m3uUrl.searchParams.set("output", "ts");
    const epgUrl = new URL("/xmltv.php", epgBase);
    epgUrl.searchParams.set("username", username);
    epgUrl.searchParams.set("password", password);

    const fetchSafe = async (url: URL) => {
      try {
        const response = await fetch(url.toString(), {
          signal: AbortSignal.timeout(25000),
          headers: { "User-Agent": "XeroStreams-ProviderCompatibilityTest/1.0" }
        });
        const contentType = response.headers.get("content-type") || "unknown";
        const body = await response.text();
        return { ok: response.ok, status: response.status, contentType, body };
      } catch (e) {
        return { ok: false, status: 0, contentType: "unknown", body: String(e?.message || e) };
      }
    };

    const [api, m3u, epg] = await Promise.all([fetchSafe(apiUrl), fetchSafe(m3uUrl), fetchSafe(epgUrl)]);
    let apiData: any = null;
    try { apiData = JSON.parse(api.body); } catch { /* non-JSON response */ }
    const m3uLines = m3u.body.split(/\r?\n/);
    const channelCount = m3uLines.filter((line) => line.startsWith("#EXTINF")).length;
    const channelSamples = m3uLines.filter((line) => line.startsWith("#EXTINF"))
      .slice(0, 5).map((line) => line.split(",").pop()?.trim() || "Unnamed channel");
    const epgProgrammeCount = (epg.body.match(/<programme\b/gi) || []).length;
    const epgChannelCount = (epg.body.match(/<channel\b/gi) || []).length;

    return Response.json({
      testedAt: new Date().toISOString(),
      transport: "HTTP (not encrypted)",
      api: {
        status: api.status,
        contentType: api.contentType,
        authenticated: !!(apiData && typeof apiData === "object" && apiData.user_info),
        accountStatus: apiData?.user_info?.status || null,
        expiry: apiData?.user_info?.exp_date || null,
        activeConnections: apiData?.user_info?.active_cons ?? null,
        maxConnections: apiData?.user_info?.max_connections ?? null,
        responseType: apiData ? "JSON" : "non-JSON"
      },
      playlist: {
        status: m3u.status,
        contentType: m3u.contentType,
        channelCount,
        sampleChannelNames: channelSamples,
        validM3U: m3u.body.startsWith("#EXTM3U")
      },
      epg: {
        status: epg.status,
        contentType: epg.contentType,
        channelCount: epgChannelCount,
        programmeCount: epgProgrammeCount,
        looksLikeXMLTV: /<tv\b/i.test(epg.body)
      }
    });
  } catch (error) {
    return Response.json({ error: error?.message || "Provider test failed" }, { status: 500 });
  }
}
