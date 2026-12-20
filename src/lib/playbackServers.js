export function playbackServerState({local=false,external=false,vidy=false,nontongo=false,selected}={}){
 const server=[1,2,3,4].includes(selected)?selected:local?1:2;
 const available=Boolean(server===1?local:server===2?external:server===3?external&&vidy:external&&nontongo);
 return {server,available};
}
