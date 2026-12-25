import {DEFAULT_API_BASE,joinApiUrl,resolveApiMedia} from './backendUrl.mjs';

// All panels and public uploaded media use the shared main API.
export const API_BASE = DEFAULT_API_BASE;
export const apiUrl = (path:string) => joinApiUrl(API_BASE,path);
export const apiMedia = <T>(data:T):T => resolveApiMedia(data,API_BASE);
