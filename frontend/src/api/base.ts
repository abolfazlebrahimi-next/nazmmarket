import {joinApiUrl,resolveApiMedia} from '../../../shared/backendUrl.mjs';

// Customer frontend uses its own origin; Vite proxies /api to the local backend.
// Production hosting should reverse-proxy /api on the customer domain as well.
export const API_BASE = '/api';
export const apiUrl = (path:string) => joinApiUrl(API_BASE,path);
export const apiMedia = <T>(data:T):T => resolveApiMedia(data,API_BASE);
