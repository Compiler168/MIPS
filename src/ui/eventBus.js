/**
 * Lightweight publish/subscribe EventBus connecting CPUEngine trace updates
 * from the central controller to decoupled UI panels.
 */
export class EventBus {
    #listeners = new Map();

    /**
     * Subscribes a callback to a named event.
     *
     * @param {string} eventName
     * @param {(payload: any) => void} handler
     * @returns {() => void} Unsubscribe function.
     */
    on(eventName, handler) {
        if (!this.#listeners.has(eventName)) {
            this.#listeners.set(eventName, new Set());
        }
        const set = this.#listeners.get(eventName);
        set.add(handler);
        return () => set.delete(handler);
    }

    /**
     * Broadcasts an event payload to all registered listeners.
     *
     * @param {string} eventName
     * @param {any} [payload]
     */
    emit(eventName, payload) {
        const set = this.#listeners.get(eventName);
        if (!set) {
            return;
        }
        for (const handler of set) {
            handler(payload);
        }
    }
}
