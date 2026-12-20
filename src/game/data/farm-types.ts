import type { Animal, Barn, Plot } from "../engine/farm-rules";

/** Dữ liệu nông trại gửi xuống client (dùng chung route handler và UI) */

export interface FarmLogEntry {
  t: number;
  who: string;
  name: string;
  action: "steal" | "help" | "caught";
  item?: string;
  qty?: number;
}

export interface FarmStats {
  harvested: number;
  stolen: number;
  helped: number;
  caught: number;
}

export interface PlotView extends Omit<Plot, "by"> {
  /** Người xem đã hái trộm ô này vụ này */
  mine?: boolean;
}

export interface FarmDTO {
  now: number;
  owner: { userId: string; name: string; restaurantName: string; level: number; exp: number; coins: number; expInto: number; expNeed: number };
  plotCount: number;
  plots: PlotView[];
  barn: Barn;
  animals: Animal[];
  maxAnimals: number;
  hasDog: boolean;
  dogFedUntil: number;
  nextPlot: { level: number; cost: number } | null;
  log: FarmLogEntry[];
  stats: FarmStats;
}

export interface Gained {
  coins: number;
  exp: number;
  items: Record<string, number>;
}

export interface FarmActionRes extends FarmDTO {
  gained: Gained;
  levelUp: number | null;
}

export interface VisitRes extends FarmDTO {
  helpsLeft: number;
  caught?: boolean;
  gained?: Gained;
  myCoins?: number;
  levelUp?: number | null;
}

export interface FarmFriend {
  userId: string;
  name: string;
  restaurantName: string;
  level: number;
  steal: number;
  help: number;
  dog: boolean;
}
