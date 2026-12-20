export function wrestlingRoot(franchises){
 return franchises.find(f=>!f.parent_id&&String(f.title).toLowerCase()==='wrestling');
}
export function wrestlingFranchiseIds(franchises){
 const root=wrestlingRoot(franchises),ids=new Set(root?[root.id]:[]);
 for(let i=0;i<franchises.length;i++)for(const f of franchises)if(ids.has(f.parent_id))ids.add(f.id);
 return ids;
}
