export type PushTarget={type:'home'|'orders'|'order'|'wallet'|'support';orderId?:string};
export type NativeDevice={deviceId:string;deviceSecret:string;token:string};
export type PushBridge={isAvailable:()=>boolean|string;getToken:()=>string;requestPermission:()=>void;getPermissionStatus:()=>string;getInitialNotification?:()=>string;onAuthChanged?:(event:string)=>void};
export const PUSH_ORIGINS:string[];
export function trustedPushOrigin(origin:string):boolean;
export function getPushBridge(win?:Window):PushBridge|null;
export function parseNativeDevice(value:unknown):NativeDevice|null;
export function safePushTarget(value:unknown):PushTarget|null;
