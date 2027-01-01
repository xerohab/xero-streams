import {parseLiveUrl} from "./liveChannels.js";

export function parseTraceCountry(body) {
  const match=String(body).match(/^loc=([A-Z]{2})\r?$/m);
  return match && !["XX","T1"].includes(match[1]) ? match[1] : "";
}
export async function visitorCountry(fetcher=fetch) {
  try {
    const response=await fetcher("/cdn-cgi/trace",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(3500)});
    if(!response.ok)return "";
    return parseTraceCountry(await response.text());
  } catch {return "";}
}
export function eventStatus(event,now=Date.now()) {
  if(!event || event.endsAt*1000<=now)return "ended";
  return event.state==="live" && event.startsAt*1000<=now ? "live" : "upcoming";
}
export function eventChannel(event) {
  if(!event || typeof event.title!=="string")return null;
  const slug=event.title.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"") || event.channelId;
  const parsed=parseLiveUrl("https://framextv.app/embed/live/"+encodeURIComponent(slug)+"?"+new URLSearchParams({country:event.country,cid:event.channelId}));
  if(!parsed)return null;
  const {slug:unused,...channel}=parsed;
  return {...channel,id:"event:"+event.id,title:event.title,category:"Sports",is_active:true};
}
export function eventStartLabel(event) {
  return new Intl.DateTimeFormat(undefined,{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}).format(new Date(event.startsAt*1000));
}
export function westHamEvent(event) {return /\bwest[\s-]+ham\b/i.test(event.title||"");}
export function sportsChannelRank(channel) {
  const title=channel.title||"";
  if(/\bsky sports\b/i.test(title)) return 0;
  if(/\b(?:tnt sports|espn|beIN sports|sportsnet|eurosport|dazn|super\s?sport|canal\+? sport)\b/i.test(title))return 1;
  return 2;
}
