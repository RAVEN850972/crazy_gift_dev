// js/core/state.js - Централизованное управление состоянием
class StateManager {
    constructor() {
        this.state = {
            user: null,
            balance: 0,
            inventory: [],
            settings: {
                sound: true,
                vibration: false,
                language: 'en'
            },
            ui: {
                isLoading: false,
                activeModal: null,
                notifications: []
            },
            game: {
                selectedCase: null,
                lastOpening: null,
                isSpinning: false
            }
        };
        
        this.listeners = new Map();
        this.persistentKeys = ['user', 'balance', 'inventory', 'settings'];
        this.loadFromStorage();
    }

    // Подписка на изменения состояния
    subscribe(path, callback) {
        if (!this.listeners.has(path)) {
            this.listeners.set(path, []);
        }
        
        this.listeners.get(path).push(callback);
        
        // Возвращаем функцию отписки
        return () => {
            const callbacks = this.listeners.get(path);
            if (callbacks) {
                const index = callbacks.indexOf(callback);
                if (index > -1) {
                    callbacks.splice(index, 1);
                }
            }
        };
    }

    // Получение значения из состояния
    get(path) {
        return this.getNestedValue(this.state, path);
    }

    // Установка значения в состояние
    set(path, value) {
        const oldValue = this.get(path);
        this.setNestedValue(this.state, path, value);
        
        // Уведомляем подписчиков
        this.notifyListeners(path, value, oldValue);
        
        // Сохраняем в localStorage если нужно
        this.saveToStorage(path);
        
        // Эмитим глобальное событие
        EventBus.emit(`state:${path}`, { value, oldValue });
    }

    // Обновление вложенного объекта
    update(path, updates) {
        const current = this.get(path);
        const newValue = { ...current, ...updates };
        this.set(path, newValue);
    }

    // Сброс состояния
    reset(path = null) {
        if (path) {
            this.set(path, this.getDefaultValue(path));
        } else {
            this.state = this.getDefaultState();
            this.saveAllToStorage();
            EventBus.emit('state:reset');
        }
    }

    // Вспомогательные методы
    getNestedValue(obj, path) {
        return path.split('.').reduce((current, key) => {
            return current && current[key] !== undefined ? current[key] : undefined;
        }, obj);
    }

    setNestedValue(obj, path, value) {
        const keys = path.split('.');
        const lastKey = keys.pop();
        const target = keys.reduce((current, key) => {
            if (!current[key] || typeof current[key] !== 'object') {
                current[key] = {};
            }
            return current[key];
        }, obj);
        
        target[lastKey] = value;
    }

    notifyListeners(path, newValue, oldValue) {
        // Уведомляем точных слушателей
        if (this.listeners.has(path)) {
            this.listeners.get(path).forEach(callback => {
                try {
                    callback(newValue, oldValue);
                } catch (error) {
                    console.error(`State listener error for path "${path}":`, error);
                }
            });
        }

        // Уведомляем родительские пути
        const pathParts = path.split('.');
        for (let i = pathParts.length - 1; i > 0; i--) {
            const parentPath = pathParts.slice(0, i).join('.');
            if (this.listeners.has(parentPath)) {
                const parentValue = this.get(parentPath);
                this.listeners.get(parentPath).forEach(callback => {
                    try {
                        callback(parentValue);
                    } catch (error) {
                        console.error(`State parent listener error for path "${parentPath}":`, error);
                    }
                });
            }
        }
    }

    // Сохранение в localStorage
    saveToStorage(path = null) {
        try {
            if (path && this.persistentKeys.some(key => path.startsWith(key))) {
                const rootKey = path.split('.')[0];
                localStorage.setItem(`state_${rootKey}`, JSON.stringify(this.state[rootKey]));
            } else if (!path) {
                this.saveAllToStorage();
            }
        } catch (error) {
            console.warn('Failed to save state to localStorage:', error);
        }
    }

    saveAllToStorage() {
        this.persistentKeys.forEach(key => {
            try {
                localStorage.setItem(`state_${key}`, JSON.stringify(this.state[key]));
            } catch (error) {
                console.warn(`Failed to save ${key} to localStorage:`, error);
            }
        });
    }

    // Загрузка из localStorage
    loadFromStorage() {
        this.persistentKeys.forEach(key => {
            try {
                const saved = localStorage.getItem(`state_${key}`);
                if (saved) {
                    this.state[key] = JSON.parse(saved);
                }
            } catch (error) {
                console.warn(`Failed to load ${key} from localStorage:`, error);
            }
        });
    }

    getDefaultState() {
        return {
            user: null,
            balance: 0,
            inventory: [],
            settings: {
                sound: true,
                vibration: false,
                language: 'en'
            },
            ui: {
                isLoading: false,
                activeModal: null,
                notifications: []
            },
            game: {
                selectedCase: null,
                lastOpening: null,
                isSpinning: false
            }
        };
    }

    getDefaultValue(path) {
        return this.getNestedValue(this.getDefaultState(), path);
    }

    // Convenience методы для частых операций
    getUser() {
        return this.get('user');
    }

    setUser(user) {
        this.set('user', user);
    }

    getBalance() {
        return this.get('balance');
    }

    setBalance(balance) {
        this.set('balance', balance);
    }

    updateBalance(amount) {
        const currentBalance = this.getBalance();
        this.setBalance(currentBalance + amount);
    }

    getInventory() {
        return this.get('inventory');
    }

    addToInventory(item) {
        const inventory = this.getInventory();
        this.set('inventory', [...inventory, item]);
    }

    removeFromInventory(itemId) {
        const inventory = this.getInventory();
        this.set('inventory', inventory.filter(item => item.id !== itemId));
    }

    // UI состояние
    setLoading(isLoading) {
        this.set('ui.isLoading', isLoading);
    }

    isLoading() {
        return this.get('ui.isLoading');
    }

    setActiveModal(modalName) {
        this.set('ui.activeModal', modalName);
    }

    getActiveModal() {
        return this.get('ui.activeModal');
    }

    // Настройки
    getSetting(key) {
        return this.get(`settings.${key}`);
    }

    setSetting(key, value) {
        this.set(`settings.${key}`, value);
    }

    // Debug методы
    getFullState() {
        return { ...this.state };
    }

    clearStorage() {
        this.persistentKeys.forEach(key => {
            localStorage.removeItem(`state_${key}`);
        });
    }
}

// Создаем глобальный instance
window.State = new StateManager();

// Подключаем к EventBus для синхронизации
EventBus.on(EventBus.EVENTS.BALANCE_UPDATED, (data) => {
    State.setBalance(data.balance);
});

EventBus.on(EventBus.EVENTS.INVENTORY_UPDATED, (data) => {
    if (data.action === 'add') {
        State.addToInventory(data.item);
    } else if (data.action === 'remove') {
        State.removeFromInventory(data.itemId);
    }
});

// Экспорт
window.StateManager = StateManager;