import {joinApiUrl,resolveApiMedia} from './backendUrl.mjs';

// All panels use their own origin. Vite proxies /api to the local backend on
// port 4000; deployed hosts must provide a corresponding reverse proxy.
export const API_BASE = '/api';
export const apiUrl = (path:string) => joinApiUrl(API_BASE,path);
export const apiMedia = <T>(data:T):T => resolveApiMedia(data,API_BASE);
