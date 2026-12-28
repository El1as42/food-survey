import type { Item } from './order.ts';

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
  /** Checked against the menu by the server. Empty when the status is not 'order'. */
  items: Item[];
  total: number;
}

export interface OrgaState {
  title: string;
  deadline: string;
  open: boolean;
  /** The page merges the orders itself, see merge.ts. */
  people: Person[];
}

export interface ApiError {
  error: string;
  reason?: 'login' | 'closed' | 'wait' | 'invalid' | 'other';
}
