// These observations come from a viewer's browser, not a provider-signed
// asset identity. They are review evidence, never automatic catalogue edits.
const coordinate=(x:any,max:number)=>Number.isSafeInteger(x)&&x>0&&x<=max?x:null;
export function expectedDurationSeconds(value:any){
 if(typeof value==='number'&&Number.isFinite(value)&&value>=60&&value<=604800)return Math.round(value);
 if(typeof value!=='string')return null;
 const m=value.trim().match(/^(\d{1,4})\s*(?:min|mins|minutes)$/i);
 if(!m)return null;
 const seconds=Number(m[1])*60;return seconds>=60&&seconds<=604800?seconds:null;
}
export function iframeObservation(mapping:any,reported:any,duration:any){
 if(!mapping||!reported||typeof reported!=='object')return null;
 const id=coordinate(reported.tmdb_id,999999999),season=coordinate(reported.season,999),episode=coordinate(reported.episode,9999);
 const observed=coordinate(reported.duration_seconds,604800),expected=expectedDurationSeconds(duration);
 const identityMismatch=(id!==null&&id!==mapping.tmdb_id)||(mapping.season>0&&((season!==null&&season!==mapping.season)||(episode!==null&&episode!==mapping.episode)));
 const durationMismatch=observed!==null&&expected!==null&&observed>=60&&Math.abs(observed-expected)>=1200&&(observed<expected*.5||observed>expected*1.75);
 if(!identityMismatch&&!durationMismatch)return null;
 return {reason:identityMismatch?'Player identity mismatch':'Player duration differs',evidence_type:identityMismatch?'iframe_identity':'iframe_duration',expected_tmdb_id:mapping.tmdb_id,expected_season:mapping.season,expected_episode:mapping.episode,...(id!==null?{reported_tmdb_id:id}:{}),...(season!==null?{reported_season:season}:{}),...(episode!==null?{reported_episode:episode}:{}),...(observed!==null?{reported_duration_seconds:observed}:{}),...(expected!==null?{expected_duration_seconds:expected}:{})};
}
