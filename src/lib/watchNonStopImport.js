import {LIVE_CATEGORIES,parseWatchNonStopUrl} from "./liveChannels.js";

// Conservative cross-provider comparison: ignore case, accents, punctuation and broadcast-resolution suffixes.
// Exact same titles across countries are skipped rather than introducing uncertain duplicates.
// Preserve non-Latin letters, not just ASCII, when comparing internationally named channels.
export function channelTitleKey(title){
  return String(title||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu," ").trim().replace(/^24\s+7\s+/i,"")
    .replace(/\s+(?:hd|fhd|uhd|sd|4k|hevc|live)(?:\s+(?:hd|fhd|uhd|sd|4k|hevc|live))*$/i,"")
    .replace(/\bnews now$/i,"news").trim();
}
const blocked=/\b(?:music|totalmusic|radio|karaoke|concerts?|lo[ -]?fi|gaming|webcams?|live cams|MTV|clubbing\s*TV|K-?pop|DJ sets?|FM radio|nursery rhymes?|lullab(?:y|ies)|baby shark|cocomelon|sing[ -]?along|songs?|e-?sports|FM|IFM|NRJ|RFM|FIP|musica|musique|musik|muzik|เพลง|音乐|音楽|뮤직|музыка)\b|\b\d+Music\b/i;
export function channelFromMeta(meta){
  if(!meta||meta.excluded!==false||typeof meta.title!=="string"||!meta.title.trim()||meta.title.length>200||blocked.test(meta.title.normalize("NFKD").replace(/\p{M}/gu,""))||!LIVE_CATEGORIES.includes(meta.category)||!/^([a-z0-9][a-z0-9-]{0,144})$/.test(meta.slug||""))return null;
  const parsed=parseWatchNonStopUrl("https://watchnonstop.com/embed/"+meta.slug+"/",meta.country);
  if(!parsed)return null;
  const {slug,...links}=parsed;
  return {...links,title:meta.title.trim(),category:meta.category,is_active:true};
}

export function novelWatchRows(rows,existingKeys,existingTitles){
  const next=[],keys=new Set(existingKeys),titles=new Set(existingTitles);
  let skipped=0,excluded=0;
  for(const meta of rows){
    const channel=channelFromMeta(meta);
    if(!channel){excluded++;continue;}
    const name=channelTitleKey(channel.title);
    if(keys.has(channel.provider_key)||(name&&titles.has(name))){skipped++;continue;}
    keys.add(channel.provider_key);if(name)titles.add(name);
    next.push(channel);
  }
  return {next,skipped,excluded};
}
