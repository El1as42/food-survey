import type { Item } from './order.ts';

/** What everybody may know who opens the page, also without a name. */
export interface Evening {
  title: string;
  /** False after closing by hand and after the deadline. */
  open: boolean;
  /** Closed only because the deadline has passed. */
  late: boolean;
  /** Milliseconds, or null without a deadline. */
  closesAt: number | null;
}

/** What a guest gets to see. Only ever about the names used in their own browser. */
export interface GuestState extends Evening {
  id: number;
  name: string;
  /** Their own code, to write down for another browser. */
  code: string;
  order: { eating: boolean; items: Item[] } | null;
  /** 0 as long as nothing has been saved. */
  rev: number;
  /** All names used in this browser, this one included. */
  mine: { id: number; name: string }[];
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

export interface OrgaState extends Evening {
  /** How many people are coming, 0 when the organiser hasn't said. */
  expected: number;
  /** The page merges the orders itself, see merge.ts. */
  people: Person[];
}

export interface ApiError {
  error: string;
  reason?: 'login' | 'closed' | 'wait' | 'invalid' | 'other' | 'taken';
  /** Comes with 'login', so the first page can show what this is about. */
  evening?: Evening;
}
