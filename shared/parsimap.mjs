// Public, browser-visible map token. Never put a Parsimap SERVICE token here.
export const DEFAULT_MAP_TOKEN = 'p17f3537405db64910a4a28f47c9d21fbb578cfcf';
export function parsimapStyle(token=DEFAULT_MAP_TOKEN){
 return `https://api.parsimap.ir/styles/parsimap-streets-v11?key=${encodeURIComponent(token.trim()||DEFAULT_MAP_TOKEN)}`;
}
