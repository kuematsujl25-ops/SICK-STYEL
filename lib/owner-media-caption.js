export const normalizeMediaCaption=v=>typeof v==='string'&&v.length<=2200&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)?v.trim():null;
export const captionHeader='X-Sickstyle-Media-Caption';
export function encodeMediaCaption(caption){
 return btoa(String.fromCharCode(...new TextEncoder().encode(caption)));
}
export function decodeMediaCaption(raw){
 if(typeof raw!=='string'||raw.length>8800||!/^[A-Za-z0-9+/]*={0,2}$/.test(raw))return null;
 try{return normalizeMediaCaption(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(raw),c=>c.charCodeAt(0))));}
 catch{return null;}
}
