// js/core/eventBus.js - Центральная система событий
class EventBus {
    constructor() {
        this.events = new Map();
        this.onceEvents = new Map();
        this.maxListeners = 100;
    }

    // Подписка на событие
    on(event, callback, context = null) {
        if (typeof callback !== 'function') {
            console.warn(`EventBus: callback для события "${event}" не является функцией`);
            return;
        }

        if (!this.events.has(event)) {
            this.events.set(event, []);
        }

        const listeners = this.events.get(event);
        
        // Проверяем лимит слушателей
        if (listeners.length >= this.maxListeners) {
            console.warn(`EventBus: превышен лимит слушателей для события "${event}"`);
            return;
        }

        listeners.push({ callback, context });
        return this; // Для chaining
    }

    // Однократная подписка на событие
    once(event, callback, context = null) {
        if (!this.onceEvents.has(event)) {
            this.onceEvents.set(event, []);
        }

        this.onceEvents.get(event).push({ callback, context });
        return this;
    }

    // Отписка от события
    off(event, callback = null, context = null) {
        if (!this.events.has(event)) return this;

        if (!callback) {
            // Удаляем все слушатели события
            this.events.delete(event);
            this.onceEvents.delete(event);
            return this;
        }

        // Удаляем конкретный слушатель
        const listeners = this.events.get(event);
        const filtered = listeners.filter(listener => 
            listener.callback !== callback || 
            (context && listener.context !== context)
        );

        if (filtered.length === 0) {
            this.events.delete(event);
        } else {
            this.events.set(event, filtered);
        }

        return this;
    }

    // Генерация события
    emit(event, data = null) {
        // Обычные слушатели
        if (this.events.has(event)) {
            const listeners = this.events.get(event);
            listeners.forEach(({ callback, context }) => {
                try {
                    if (context) {
                        callback.call(context, data);
                    } else {
                        callback(data);
                    }
                } catch (error) {
                    console.error(`EventBus: ошибка в слушателе события "${event}":`, error);
                }
            });
        }

        // Однократные слушатели
        if (this.onceEvents.has(event)) {
            const onceListeners = this.onceEvents.get(event);
            onceListeners.forEach(({ callback, context }) => {
                try {
                    if (context) {
                        callback.call(context, data);
                    } else {
                        callback(data);
                    }
                } catch (error) {
                    console.error(`EventBus: ошибка в once слушателе события "${event}":`, error);
                }
            });
            
            // Удаляем все once слушатели после выполнения
            this.onceEvents.delete(event);
        }

        return this;
    }

    // Проверка наличия слушателей
    hasListeners(event) {
        return this.events.has(event) || this.onceEvents.has(event);
    }

    // Получение количества слушателей
    getListenerCount(event) {
        const regularCount = this.events.has(event) ? this.events.get(event).length : 0;
        const onceCount = this.onceEvents.has(event) ? this.onceEvents.get(event).length : 0;
        return regularCount + onceCount;
    }

    // Очистка всех событий
    clear() {
        this.events.clear();
        this.onceEvents.clear();
        return this;
    }

    // Получение списка всех событий
    getEvents() {
        const allEvents = new Set([
            ...this.events.keys(),
            ...this.onceEvents.keys()
        ]);
        return Array.from(allEvents);
    }

    // Namespace события (для группировки)
    namespace(prefix) {
        return {
            on: (event, callback, context) => this.on(`${prefix}:${event}`, callback, context),
            once: (event, callback, context) => this.once(`${prefix}:${event}`, callback, context),
            off: (event, callback, context) => this.off(`${prefix}:${event}`, callback, context),
            emit: (event, data) => this.emit(`${prefix}:${event}`, data)
        };
    }
}

// Создаем глобальный instance
window.EventBus = new EventBus();

// Предустановленные события для типизации
window.EventBus.EVENTS = {
    // Auth события
    AUTH_REQUIRED: 'auth:required',
    AUTH_SUCCESS: 'auth:success',
    AUTH_FAILED: 'auth:failed',
    
    // UI события
    BALANCE_UPDATED: 'balance:updated',
    INVENTORY_UPDATED: 'inventory:updated',
    MODAL_OPEN: 'modal:open',
    MODAL_CLOSE: 'modal:close',
    
    // Game события
    CASE_OPENED: 'game:case_opened',
    ITEM_WON: 'game:item_won',
    UPGRADE_ATTEMPTED: 'game:upgrade_attempted',
    
    // Payment события
    PAYMENT_STARTED: 'payment:started',
    PAYMENT_SUCCESS: 'payment:success',
    PAYMENT_FAILED: 'payment:failed',
    
    // WebSocket события
    WS_CONNECTED: 'ws:connected',
    WS_DISCONNECTED: 'ws:disconnected',
    WS_MESSAGE: 'ws:message'
};