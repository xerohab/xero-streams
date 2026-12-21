import test from 'node:test';
import assert from 'node:assert/strict';
import {licensedEmbed,validateMapping} from '../base44/shared/licensedEmbed.ts';
import {frameXUrl,frameXEvent,frameXIdentityMismatch,FRAME_X_ORIGIN} from '../src/lib/frameXTV.js';
import handler from '../base44/functions/adminLicensedEmbeds/entry.ts';
test('external mapping is specific to a movie or exact episode, not paid/adult content',()=>{
 assert.deepEqual(validateMapping({id:'m'},12),{tmdb_id:12,season:0,episode:0});
 assert.deepEqual(validateMapping({series_id:'s',season_number:2,episode_number:3},12),{tmdb_id:12,season:2,episode:3});
 assert.equal(validateMapping({series_id:'s',season_number:0,episode_number:1},12),null);
 assert.equal(validateMapping({is_for_sale:true},12),null);assert.equal(validateMapping({is_adult:true},12),null);
});
test('source must have explicit authorization and be enabled; upcoming sources not exposed',async()=>{
 const v={id:'m',has_external_playback:true},row={provider:'framextv',tmdb_id:12,season:0,episode:0,authorized:true,enabled:true};
 const db={LicensedEmbedSource:{filter:async()=>[row]}};
 assert.deepEqual(await licensedEmbed(db,v),{provider:'framextv',tmdb_id:12,season:0,episode:0,nontongo_available:true});
 assert.equal(await licensedEmbed(db,{...v,coming_soon:true}),null);
 row.authorized=false;assert.equal(await licensedEmbed(db,v),null);
});
test('iframe is constrained to provider, exact episode, and no global switching',()=>{
 const url=new URL(frameXUrl({provider:'framextv',tmdb_id:12,season:2,episode:3},120));
 assert.equal(url.origin,FRAME_X_ORIGIN);assert.equal(url.pathname,'/embed/12/2/3');
 assert.equal(url.searchParams.has('server'),false);
 assert.equal(url.searchParams.get('episodeSelector'),'0');assert.equal(url.searchParams.get('nextEpisode'),'0');
 assert.equal(frameXUrl({provider:'other',tmdb_id:12,season:0,episode:0}),null);
});
test('postMessage rejects other frames/origins/episodes and invalid times',()=>{
 const source={},mapping={tmdb_id:12,season:2,episode:3};
 const ev={origin:FRAME_X_ORIGIN,source,data:{event:'frameXTV:progress',id:12,season:2,episode:3,currentTime:100,duration:300}};
 assert.equal(frameXEvent({...ev,origin:'https://evil.example'},source,mapping),null);
 assert.equal(frameXEvent({...ev,source:{}},source,mapping),null);
 assert.equal(frameXEvent({...ev,data:{...ev.data,episode:4}},source,mapping),null);
 assert.equal(frameXEvent({...ev,data:{...ev.data,currentTime:999}},source,mapping),null);
 assert.equal(frameXEvent(ev,source,mapping).currentTime,100);
});
test('non-admin users cannot approve embeds',async()=>{
 globalThis.__testClient={auth:{me:async()=>({id:'viewer',role:'user'})},asServiceRole:{entities:{}}};
 const r=await handler(new Request('https://example.test',{method:'POST',body:JSON.stringify({action:'save',ids:['m'],tmdb_id:12,authorized:true,publish:false})}));assert.equal(r.status,403);
});

test('explicit identity mismatch is detected but unknown identity is not assumed wrong',()=>{
 const source={},mapping={tmdb_id:12,season:2,episode:3};
 const ev={origin:FRAME_X_ORIGIN,source,data:{event:'frameXTV:ready',id:12,season:2,episode:4}};
 assert.equal(frameXIdentityMismatch(ev,source,mapping),true);
 assert.equal(frameXIdentityMismatch({...ev,source:{}},source,mapping),false);
 assert.equal(frameXIdentityMismatch({...ev,data:{event:'frameXTV:ready'}},source,mapping),false);
 assert.equal(frameXIdentityMismatch({...ev,data:{...ev.data,episode:3}},source,mapping),false);
});

test('Server 4 URL only accepts exact verified movie or TV coordinates',async()=>{
 const {nontongoUrl}=await import('../src/lib/nontongo.js');
 const m={provider:'framextv',tmdb_id:360920,season:0,episode:0};
 assert.equal(nontongoUrl(m),null);
 assert.ok(nontongoUrl(m,{preview:true})?.endsWith('/embed/movie/360920'));
 assert.ok(nontongoUrl({...m,nontongo_verified:true,season:2,episode:3})?.endsWith('/embed/tv/360920/2/3'));
 assert.equal(nontongoUrl({...m,nontongo_verified:true,tmdb_id:'360920'}),null);
 assert.equal(nontongoUrl({...m,nontongo_verified:true,season:0,episode:2}),null);
});
test('Server 4 approval is tied to identity and cannot override hosted media',async()=>{
 const v={id:'m',has_external_playback:true};
 const row={provider:'framextv',tmdb_id:12,season:0,episode:0,authorized:true,enabled:true,nontongo_enabled:true,nontongo_verified_key:'12:0:0',nontongo_verified_at:'2025-01-01T00:00:00Z',nontongo_verified_by:'admin'};
 const db={LicensedEmbedSource:{filter:async()=>[row]},ProtectedMediaSource:{filter:async()=>[]}};
 assert.equal((await licensedEmbed(db,v)).nontongo_verified,true);
 row.tmdb_id=13;
 assert.equal((await licensedEmbed(db,v)).nontongo_verified,undefined);
 row.tmdb_id=12;
 assert.equal(await licensedEmbed(db,{...v,coming_soon:true}),null);
 assert.equal(await licensedEmbed(db,{...v,has_playback:true}),null);
});
test('Server 4 admin endpoint rejects non-admin users',async()=>{
 const {default:admin}=await import('../base44/functions/server4Admin/entry.ts');
 globalThis.__testClient={auth:{me:async()=>({id:'viewer',role:'user'})}};
 const response=await admin(new Request('https://example.test',{method:'POST',body:JSON.stringify({action:'enable',video_id:'m',confirmed:true,mapping_key:'12:0:0'})}));
 assert.equal(response.status,403);
});
test('catalogue-wide Server 4 eligibility is not proof of playback and opt-out is respected',async()=>{
 const v={id:'m',has_external_playback:true},row={provider:'framextv',tmdb_id:12,season:0,episode:0,authorized:true,enabled:true};
 const db={LicensedEmbedSource:{filter:async()=>[row]}};
 const result=await licensedEmbed(db,v);
 assert.equal(result.nontongo_available,true);assert.equal(result.nontongo_verified,undefined);
 row.nontongo_disabled=true;assert.equal((await licensedEmbed(db,v)).nontongo_available,undefined);
 row.authorized=false;assert.equal(await licensedEmbed(db,v),null);
});
test('four server selection defaults local then external and never silently switches unavailable selections',async()=>{
 const {playbackServerState}=await import('../src/lib/playbackServers.js');
 assert.deepEqual(playbackServerState({local:true,external:true}),{server:1,available:true});
 assert.deepEqual(playbackServerState({external:true}),{server:2,available:true});
 assert.deepEqual(playbackServerState({external:true,selected:1}),{server:1,available:false});
 assert.deepEqual(playbackServerState({local:true,selected:4}),{server:4,available:false});
 assert.deepEqual(playbackServerState({external:true,nontongo:true,selected:4}),{server:4,available:true});
});

test('unsandboxed Server 2 diagnostics are admin-only and never inherited by another server',async()=>{
 const {allowUnsandboxedDiagnostic}=await import('../src/lib/playbackServers.js');
 assert.equal(allowUnsandboxedDiagnostic('admin',{server:2,unsandboxedTest:true}),true);
 assert.equal(allowUnsandboxedDiagnostic('user',{server:2,unsandboxedTest:true}),false);
 assert.equal(allowUnsandboxedDiagnostic('admin',{server:3,unsandboxedTest:true}),false);
 assert.equal(allowUnsandboxedDiagnostic('admin',{server:2}),false);
 assert.equal(Boolean(allowUnsandboxedDiagnostic(null,null)),false);
});

test('compatibility sandbox remains admin-only and never grants popup or top navigation permission',async()=>{
 const {allowCompatibilityDiagnostic,frameXSandbox}=await import('../src/lib/playbackServers.js');
 assert.equal(allowCompatibilityDiagnostic('admin',{server:2,compatibilityTest:true}),true);
 assert.equal(allowCompatibilityDiagnostic('user',{server:2,compatibilityTest:true}),false);
 assert.equal(allowCompatibilityDiagnostic('admin',{server:3,compatibilityTest:true}),false);
 const flags=frameXSandbox(false,true).split(' ');
 for(const flag of ['allow-forms','allow-pointer-lock','allow-orientation-lock'])assert.ok(flags.includes(flag));
 assert.ok(!flags.some(flag=>flag.startsWith('allow-popups')||flag.startsWith('allow-top-navigation')||flag==='allow-downloads'));
 assert.notEqual(frameXSandbox(false,false),frameXSandbox(false,true));
 assert.equal(frameXSandbox(true,false),undefined);
});

test('documented FrameXTV providers can be selected without a global sandbox opt-out',async()=>{
 const {frameXUrl,FRAME_X_PROVIDERS}=await import('../src/lib/frameXTV.js');
 const {allowUnprotectedBackup,frameXSandbox}=await import('../src/lib/playbackServers.js');
 const m={provider:'framextv',tmdb_id:12,season:0,episode:0};
 for(const source of FRAME_X_PROVIDERS.slice(1))assert.equal(new URL(frameXUrl(m,0,source)).searchParams.get('server'),source);
 assert.equal(new URL(frameXUrl(m,0,'invalid')).searchParams.has('server'),false);
 assert.equal(new URL(frameXUrl(m,0,'auto')).searchParams.has('server'),false);
 assert.equal(Boolean(allowUnprotectedBackup({server:2})),false);
 assert.equal(allowUnprotectedBackup({server:2,backupMode:true}),true);
 assert.equal(allowUnprotectedBackup({server:2,backupMode:true},true),false);
 assert.equal(allowUnprotectedBackup({server:3,backupMode:true}),false);
 assert.ok(frameXSandbox(false,false));
});
