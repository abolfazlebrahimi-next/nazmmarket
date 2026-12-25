import {readFile,stat} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
const root=resolve(process.argv[2]||'dist');
const html=await readFile(resolve(root,'index.html'),'utf8');
if(/(?:src|href)=["']\/?src\//.test(html))throw Error('Source index.html was used instead of a production build.');
const files=[...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m=>m[1]).filter(p=>!p.startsWith('http')&&!p.startsWith('data:')&&!p.startsWith('#'));
if(!files.some(p=>/\.js(?:\?|$)/.test(p)))throw Error('No built JavaScript entry found.');
for(const path of files){const file=resolve(root,path.replace(/^\//,'').split('?')[0]);if(!file.startsWith(root+sep))throw Error('Unsafe asset path.');const s=await stat(file).catch(()=>null);if(!s?.isFile()||!s.size)throw Error(`Missing or empty deployment file: ${path}`);}
console.log(`[deploy] verified index.html and ${files.length} referenced assets in ${root}. Upload ALL contents of this folder to the subdomain document root.`);
