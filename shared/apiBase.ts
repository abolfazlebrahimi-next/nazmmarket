import {DEFAULT_API_BASE,joinApiUrl,resolveApiMedia} from './backendUrl.mjs';

// Every panel sends API requests and uploaded-media requests to the local backend.
export const API_BASE = DEFAULT_API_BASE;
export const apiUrl = (path:string) => joinApiUrl(API_BASE,path);
export const apiMedia = <T>(data:T):T => resolveApiMedia(data,API_BASE);
