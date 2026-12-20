export const REQUEST_STATUS_LABELS={pending:"Pending",approved:"Approved",processing:"Processing",fulfilled:"Available Now",declined:"Declined"};
export const requestStatusLabel=status=>REQUEST_STATUS_LABELS[status]||"Pending";
export function requestContentPath(req){if(req.status!=="fulfilled"||!req.fulfilled_content_id)return null;const route={video:"/watch",series:"/series",franchise:"/franchise"}[req.fulfilled_content_type];return route?route+"?id="+encodeURIComponent(req.fulfilled_content_id):null;}
