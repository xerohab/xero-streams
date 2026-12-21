// Test only: never persist an opt-out or apply it to ordinary viewers.
export const allowUnsandboxedDiagnostic=(role,choice)=>role==="admin"&&choice?.server===2&&choice.unsandboxedTest===true;
export const allowCompatibilityDiagnostic=(role,choice)=>role==="admin"&&choice?.server===2&&choice.compatibilityTest===true;
// An explicit per-title opt-in is the only public path to an unprotected backup.
export const allowUnprotectedBackup=(choice,kids=false)=>!kids&&choice?.server===2&&choice.backupMode===true;
export const frameXSandbox=(unsandboxed=false,compatibility=false)=>unsandboxed?undefined:compatibility?"allow-scripts allow-same-origin allow-presentation allow-forms allow-pointer-lock allow-orientation-lock":"allow-scripts allow-same-origin allow-presentation";
export function playbackServerState({local=false,external=false,vidy=false,nontongo=false,selected}={}){
 const server=[1,2,3,4].includes(selected)?selected:local?1:2;
 const available=Boolean(server===1?local:server===2?external:server===3?external&&vidy:external&&nontongo);
 return {server,available};
}
