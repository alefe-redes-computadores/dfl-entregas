'use client';
import {temporalTouch} from '@/components/ui/TemporalSelectionSheet';
export type OperationalFilterOption<T extends string>={value:T;label:string;count:number};
export function OperationalFilterBar<T extends string>({label,value,options,onChange}:{label:string;value:T;options:readonly OperationalFilterOption<T>[];onChange:(next:T)=>void}){
 return <div role="group" aria-label={label} className="dfl-experience-filterbar">{options.map(option=><button type="button" key={option.value} aria-pressed={value===option.value} onClick={()=>{temporalTouch();onChange(option.value);}} className="dfl-experience-filter"><span>{option.label}</span><strong>{option.count}</strong></button>)}</div>;
}
