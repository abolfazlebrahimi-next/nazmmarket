import {joinApiUrl,resolveApiMedia} from './backendUrl.mjs';
// Same-origin requests reach the local backend through each panel's Vite proxy.
export const API_BASE = '/api';
export const apiUrl = (path:string) => joinApiUrl(API_BASE,path);
export const apiMedia = <T>(data:T):T => resolveApiMedia(data,API_BASE);
