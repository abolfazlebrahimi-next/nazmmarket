export function boundaryDistanceKm(point?: {lat?:unknown;lng?:unknown}|null):number|null;
export function deliveryTariff(point?: {lat?:unknown;lng?:unknown}|null,surcharge?:number):{fee:number;zone:string;boundaryDistanceKm:number}|null;
