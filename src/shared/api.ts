import type { Item } from './order.ts';
import type { MergedOrder } from './merge.ts';

/** What a guest gets to see. Only ever about themselves. */
export interface GuestState {
  id: number;
  name: string;
  title: string;
  deadline: string;
  open: boolean;
  order: { eating: boolean; items: Item[] } | null;
  /** 0 as long as nothing has been saved. */
  rev: number;
}

export type Status = 'order' | 'none' | 'missing' | 'broken';

export interface Person {
  id: number;
  name: string;
  code: string;
  status: Status;
  dishes: string[];
  total: number;
}

export interface OrgaState {
  title: string;
  deadline: string;
  open: boolean;
  people: Person[];
  merged: MergedOrder;
  text: string;
}

export interface ApiError {
  error: string;
  reason?: 'login' | 'closed' | 'wait' | 'invalid' | 'other';
}
