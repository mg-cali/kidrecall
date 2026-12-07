import type { FollowKind } from "@/lib/alerts/validate";

export interface Subscription {
  id: string;
  email: string;
  followKind: FollowKind;
  followValue: string;
  followKey: string;
  itemBrand: string | null;
  itemProduct: string | null;
  itemModel: string | null;
  disclaimerAcceptedAt: string | null;
  disclaimerVersion: string | null;
  status: "pending" | "active";
  createdAt: string;
  confirmedAt: string | null;
}

export interface Delivery {
  id: string;
  subscriptionId: string;
  recallId: string;
  sentAt: string | null;
}

export interface AlertStore {
  getById(id: string): Promise<Subscription | null>;
  getByKey(email: string, kind: FollowKind, followKey: string): Promise<Subscription | null>;
  /** Inserts a row, or returns the row already stored for that email and follow. Does not downgrade an active row. */
  insertPending(row: Subscription): Promise<Subscription>;
  save(row: Subscription): Promise<void>;
  remove(id: string): Promise<boolean>;
  listByEmail(email: string): Promise<Subscription[]>;
  /** Deletes every follow for the email, and the delivery rows that pointed at them. */
  removeAllForEmail(email: string): Promise<number>;
  listActive(): Promise<Subscription[]>;
  hasBaseline(): Promise<boolean>;
  setBaseline(at: string): Promise<void>;
  noteRun(at: string): Promise<void>;
  seenIds(): Promise<Set<string>>;
  markSeen(ids: string[]): Promise<void>;
  unsent(): Promise<Delivery[]>;
  ensureDeliveries(rows: Array<{ subscriptionId: string; recallId: string }>): Promise<void>;
  markSent(deliveryIds: string[], sentAt: string): Promise<void>;
  /** Returns true when the attempt is still inside the limit. */
  bumpRate(bucket: string, limit: number, windowMs: number, nowMs: number): Promise<boolean>;
}
