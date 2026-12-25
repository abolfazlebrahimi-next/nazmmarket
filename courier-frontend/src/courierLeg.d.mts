export function validPoint(point:unknown):boolean;
export function courierLeg(origin:unknown,order?:Record<string,any>):{destination:{lat:number;lng:number};label:string;km:number|null}|null;
