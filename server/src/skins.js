/* Skin quân cờ: chỉ là trang trí, KHÔNG ảnh hưởng luật. Server chỉ giữ danh sách id hợp lệ và chuyển cho đối thủ.
   Mở khóa chỉ kiểm ở client (localStorage) nên server không biết/không cần biết ai đã mở khóa. Giữ danh sách này TRÙNG với js/pskin.js (PSkin.IDS). */
export const SKIN_IDS=['santa','cowboy','nonla','swim','bikini','skirt','drip','baby','police','pizza','ghutra'];
export function cleanSkin(s){return typeof s==='string'&&SKIN_IDS.includes(s)?s:'';}
