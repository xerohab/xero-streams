import {base44} from "@/api/base44Client";
import {useProfile} from "@/lib/ProfileContext";
export async function callCommunity(action,data={}){
 const r=await base44.functions.invoke("communityHub",{action,...data});
 if(!r.data||r.data.error)throw Error(r.data?.error||"Community service unavailable");return r.data;
}
export function useCommunityAccess(){
 const {activeProfile,profileAccess}=useProfile()||{};
 return activeProfile&&!activeProfile.is_kids&&profileAccess?.token?{profile_id:activeProfile.id,access_token:profileAccess.token}:null;
}
