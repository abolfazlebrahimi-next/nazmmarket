export const PUSH_ORIGINS=['https://my.nazarabadshop.ir','https://sel.nazarabadshop.ir','https://cor.nazarabadshop.ir','https://admin.nazarabadshop.ir'];
export function trustedPushOrigin(origin){return PUSH_ORIGINS.includes(origin);}
export function getPushBridge(win=globalThis.window){
 if(!win||!trustedPushOrigin(win.location?.origin))return null;
 try{const bridge=win.NazarabadPush;return bridge&&(bridge.isAvailable()===true||bridge.isAvailable()==='true')?bridge:null;}catch{return null;}
}
export function parseNativeDevice(value){
 try{
  const data=typeof value==='string'?JSON.parse(value):value;
  if(!data||!/^[a-zA-Z0-9:_-]{16,128}$/.test(data.deviceId)||!/^[a-f0-9]{64}$/.test(data.deviceSecret)||typeof data.token!=='string'||data.token.length<20||data.token.length>4096||/\s/.test(data.token))return null;
  return {deviceId:data.deviceId,deviceSecret:data.deviceSecret,token:data.token};
 }catch{return null;}
}
export function safePushTarget(value){
 if(!value||!['home','orders','order','wallet','support'].includes(value.type))return null;
 if(value.type==='order'&&!/^NM-[A-Z0-9-]{1,36}$/.test(String(value.orderId||'')))return null;
 return value.type==='order'?{type:'order',orderId:value.orderId}:{type:value.type};
}
