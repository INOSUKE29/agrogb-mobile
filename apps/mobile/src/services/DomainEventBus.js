/**
 * DomainEventBus
 * Barramento leve de eventos de domínio em memória para desacoplar
 * efeitos colaterais (atualização de estoque, auditoria explícita, alertas locais)
 * sem acoplar telas nem criar ciclos de dependência.
 */

export const DOMAIN_EVENTS = Object.freeze({
    OUTBOX_UPDATED: 'sync:outbox_updated',
    SYNC_COMPLETED: 'sync:completed',
    STOCK_CHANGED: 'stock:changed',
    FIELD_OPERATION_RECORDED: 'field:operation_recorded',
    ANIMAL_EVENT_RECORDED: 'animal:event_recorded',
});

class DomainEventBusService {
    constructor() {
        this.handlers = new Map();
    }

    on(eventName, handler) {
        if (!eventName || typeof handler !== 'function') {
            return () => {};
        }
        if (!this.handlers.has(eventName)) {
            this.handlers.set(eventName, new Set());
        }
        const set = this.handlers.get(eventName);
        set.add(handler);
        return () => this.off(eventName, handler);
    }

    once(eventName, handler) {
        if (!eventName || typeof handler !== 'function') {
            return () => {};
        }
        const wrapper = (payload) => {
            this.off(eventName, wrapper);
            handler(payload);
        };
        return this.on(eventName, wrapper);
    }

    off(eventName, handler) {
        const set = this.handlers.get(eventName);
        if (!set) return;
        set.delete(handler);
        if (set.size === 0) {
            this.handlers.delete(eventName);
        }
    }

    emit(eventName, payload = {}) {
        const set = this.handlers.get(eventName);
        if (!set || set.size === 0) return;

        for (const handler of Array.from(set)) {
            try {
                handler(payload);
            } catch (err) {
                console.warn(`[DomainEventBus] Erro no listener de "${eventName}":`, err?.message || err);
            }
        }
    }

    clear(eventName) {
        if (eventName) {
            this.handlers.delete(eventName);
        } else {
            this.handlers.clear();
        }
    }
}

export const DomainEventBus = new DomainEventBusService();
export default DomainEventBus;
