export type Kind='player'|'ai'|'zombie'|'loot';
export type Point={id:string;kind:Kind;type:string;name:string;x:number;y:number;z:number;heading:number};
export type Frame={world:string;channel:string;sequence:number;registered:number;truncated:boolean;receivedAt:number;revision:number;entities:Point[]};

export type Health={world:string;epoch:string;fps:number;fpsSource?:"rpt"|"unavailable"|"legacy";mode:number;scans:number;tickMaxMs:number;bytes:number;actors:number;zombies:number;loot:number;receivedAt:number;revision:number};
