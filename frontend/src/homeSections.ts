import type {Product} from './data';
import {amazingDeals,energizingDrinks} from './campaigns';
export type HomeSection={id:string;title:string;source:'deals'|'category'|'energy'|'manual';category:string;productIds:number[];tone:'plain'|'deal'|'blue'|'offer';enabled:boolean};
export function sectionProducts(section:HomeSection,available:Product[]){
 // Deals always mean strictly over 5%, including manually selected products.
 const selected=section.source==='manual'||section.productIds.length ? section.productIds.flatMap(id=>available.find(p=>p.id===id)??[]):available;
 if(section.source==='deals')return amazingDeals(selected);
 if(section.source==='energy')return section.productIds.length?selected:energizingDrinks(selected);
 if(section.source==='category')return section.productIds.length?selected:selected.filter(p=>p.category===section.category);
 return selected;
}
