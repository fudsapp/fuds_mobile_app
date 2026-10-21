/**
 * Event emitter for 111 Schedule mutations.
 *
 * Emits whenever a user selects, changes quantity, or removes a scheduled meal
 * on the Schedule screen or Pick Meal screen, or checks out a schedule.
 *
 * The Orders/Cart tab subscribes to this to keep the "111 cart" card and badge
 * actively up to date in real time.
 */

type ScheduleListener = () => void;

class ScheduleEventEmitter {
  private listeners: Set<ScheduleListener> = new Set();

  subscribe(listener: ScheduleListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emitChange(): void {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.warn('Error in schedule change listener:', err);
      }
    });
  }
}

export const scheduleEvents = new ScheduleEventEmitter();
