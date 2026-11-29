// Observer / publish-subscribe: services publish "something changed for user X"; listeners (the
// real-time layer, later notifications) subscribe. Publishers do not know who listens.

export type DomainEvent =
  /** A tracked title was added, changed (status, episodes) or removed. */
  | { type: 'tracking.changed'; userId: number; itemId?: number }
  /** Account details changed (username, e-mail, avatar). */
  | { type: 'account.changed'; userId: number }
  /** A universe was created, renamed, deleted or its titles changed. */
  | { type: 'universes.changed'; userId: number }
  /** Some of the user's login sessions were ended (logout elsewhere, password change/reset). */
  | { type: 'sessions.revoked'; userId: number };

type Listener = (event: DomainEvent) => void;

export class EventBus {
  private readonly listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(event: DomainEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // A failing listener must never break the request that caused the event.
      }
    }
  }
}
