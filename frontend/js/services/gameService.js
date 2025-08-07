// js/services/gameService.js - Основная игровая логика
class GameService {
    constructor() {
        this.isProcessing = false;
        this.currentCase = null;
        this.rouletteItems = [];
    }
 
    // Получение списка кейсов
    async getCases() {
        try {
            const response = await api.get('/cases');
            return response.data.cases;
        } catch (error) {
            console.error('GameService: ошибка получения кейсов:', error);
            throw error;
        }
    }
 
    // Получение информации о кейсе
    async getCaseDetails(caseId) {
        try {
            const response = await api.get(`/cases/${caseId}/items`);
            this.currentCase = response.data;
            return this.currentCase;
        } catch (error) {
            console.error(`GameService: ошибка получения кейса ${caseId}:`, error);
            throw error;
        }
    }
 
    // Открытие кейса
    async openCase(caseId, paymentMethod = 'balance') {
        if (this.isProcessing) {
            throw new Error('Уже обрабатывается другая операция');
        }
 
        this.isProcessing = true;
        
        try {
            // Проверяем баланс перед открытием
            const userBalance = State.getBalance();
            const caseDetails = await this.getCaseDetails(caseId);
            
            if (paymentMethod === 'balance' && userBalance < caseDetails.case.price) {
                throw new Error('Недостаточно средств для открытия кейса');
            }
 
            // Эмитим событие начала открытия
            EventBus.emit(EventBus.EVENTS.CASE_OPENED, { 
                caseId, 
                paymentMethod, 
                status: 'started' 
            });
 
            // Отправляем запрос на сервер
            const response = await api.post(`/cases/${caseId}/open`, {
                payment_method: paymentMethod
            });
 
            const result = response.data;
            
            // Обновляем баланс
            if (result.new_balance !== undefined) {
                State.setBalance(result.new_balance);
                EventBus.emit(EventBus.EVENTS.BALANCE_UPDATED, { 
                    balance: result.new_balance 
                });
            }
 
            // Добавляем предмет в инвентарь
            if (result.opening.won_item) {
                State.addToInventory({
                    id: Date.now(),
                    item: result.opening.won_item,
                    current_value: result.opening.won_item.value,
                    acquired_at: new Date().toISOString(),
                    acquired_from: 'case_opening'
                });
 
                EventBus.emit(EventBus.EVENTS.INVENTORY_UPDATED, {
                    action: 'add',
                    item: result.opening.won_item
                });
            }
 
            // Эмитим событие успешного открытия
            EventBus.emit(EventBus.EVENTS.CASE_OPENED, { 
                caseId, 
                paymentMethod, 
                status: 'success',
                result: result.opening
            });
 
            EventBus.emit(EventBus.EVENTS.ITEM_WON, {
                item: result.opening.won_item,
                case: caseDetails.case
            });
 
            return result.opening;
 
        } catch (error) {
            EventBus.emit(EventBus.EVENTS.CASE_OPENED, { 
                caseId, 
                paymentMethod, 
                status: 'error', 
                error: error.message 
            });
            throw error;
        } finally {
            this.isProcessing = false;
        }
    }
 
    // Генерация последовательности рулетки
    generateRouletteSequence(caseItems, winningItem) {
        const sequence = [];
        const totalItems = 50; // Общее количество элементов в рулетке
        const winPosition = Math.floor(totalItems * 0.6); // Выигрышная позиция ближе к концу
 
        // Заполняем рулетку случайными предметами с учетом весов
        for (let i = 0; i < totalItems; i++) {
            if (i === winPosition) {
                // Устанавливаем выигрышный предмет
                sequence.push({
                    ...winningItem,
                    position: i,
                    isWinner: true
                });
            } else {
                // Выбираем случайный предмет с учетом весов
                const randomItem = this.selectRandomItem(caseItems);
                sequence.push({
                    ...randomItem,
                    position: i,
                    isWinner: false
                });
            }
        }
 
        this.rouletteItems = sequence;
        return sequence;
    }
 
    // Выбор случайного предмета с учетом весов
    selectRandomItem(items) {
        const totalWeight = items.reduce((sum, item) => sum + (item.weight || 1), 0);
        let random = Math.random() * totalWeight;
 
        for (const item of items) {
            random -= (item.weight || 1);
            if (random <= 0) {
                return item;
            }
        }
 
        return items[0]; // Fallback
    }
 
    // Получение инвентаря
    async getInventory(filter = 'all') {
        try {
            const response = await api.get('/inventory', { filter });
            const inventory = response.data.items;
            
            // Обновляем локальное состояние
            State.set('inventory', inventory);
            
            return inventory;
        } catch (error) {
            console.error('GameService: ошибка получения инвентаря:', error);
            // Возвращаем локальные данные в случае ошибки
            return State.getInventory();
        }
    }
 
    // Продажа предмета
    async sellItem(inventoryId) {
        try {
            const response = await api.post(`/inventory/${inventoryId}/sell`);
            const result = response.data;
 
            // Обновляем баланс
            State.setBalance(result.new_balance);
            
            // Удаляем предмет из инвентаря
            const inventory = State.getInventory();
            const updatedInventory = inventory.filter(item => item.id !== inventoryId);
            State.set('inventory', updatedInventory);
 
            // Эмитим события
            EventBus.emit(EventBus.EVENTS.BALANCE_UPDATED, { 
                balance: result.new_balance 
            });
            
            EventBus.emit(EventBus.EVENTS.INVENTORY_UPDATED, {
                action: 'remove',
                itemId: inventoryId
            });
 
            return result;
 
        } catch (error) {
            console.error('GameService: ошибка продажи предмета:', error);
            throw error;
        }
    }
 
    // Заявка на вывод предмета
    async withdrawItem(inventoryId, contactInfo) {
        try {
            const response = await api.post(`/inventory/${inventoryId}/withdraw`, {
                contact_info: contactInfo
            });
 
            const result = response.data;
 
            // Помечаем предмет как выведенный в локальном состоянии
            const inventory = State.getInventory();
            const updatedInventory = inventory.map(item => 
                item.id === inventoryId 
                    ? { ...item, is_withdrawn: true, withdrawal_status: 'pending' }
                    : item
            );
            State.set('inventory', updatedInventory);
 
            EventBus.emit(EventBus.EVENTS.INVENTORY_UPDATED, {
                action: 'withdraw',
                itemId: inventoryId,
                withdrawalId: result.withdrawal_id
            });
 
            return result;
 
        } catch (error) {
            console.error('GameService: ошибка вывода предмета:', error);
            throw error;
        }
    }
 
    // Попытка апгрейда предмета
    async upgradeItem(inventoryId, targetItemId) {
        if (this.isProcessing) {
            throw new Error('Уже обрабатывается другая операция');
        }
 
        this.isProcessing = true;
 
        try {
            const response = await api.post('/upgrades/attempt', {
                inventory_id: inventoryId,
                target_item_id: targetItemId
            });
 
            const result = response.data.upgrade;
 
            // Обновляем баланс если изменился
            if (response.data.new_balance !== undefined) {
                State.setBalance(response.data.new_balance);
                EventBus.emit(EventBus.EVENTS.BALANCE_UPDATED, { 
                    balance: response.data.new_balance 
                });
            }
 
            // Обновляем инвентарь
            const inventory = State.getInventory();
            let updatedInventory;
 
            if (result.is_successful) {
                // Заменяем старый предмет на новый
                updatedInventory = inventory.map(item => 
                    item.id === inventoryId 
                        ? {
                            id: result.result_item.id,
                            item: result.result_item,
                            current_value: result.result_item.value,
                            upgrade_level: (item.upgrade_level || 0) + 1,
                            acquired_at: item.acquired_at,
                            acquired_from: 'upgrade'
                        }
                        : item
                );
            } else {
                // Удаляем предмет при неудаче
                updatedInventory = inventory.filter(item => item.id !== inventoryId);
            }
 
            State.set('inventory', updatedInventory);
 
            // Эмитим событие
            EventBus.emit(EventBus.EVENTS.UPGRADE_ATTEMPTED, {
                success: result.is_successful,
                originalItemId: inventoryId,
                targetItemId: targetItemId,
                resultItem: result.result_item,
                chance: result.chance_was
            });
 
            EventBus.emit(EventBus.EVENTS.INVENTORY_UPDATED, {
                action: result.is_successful ? 'upgrade' : 'remove',
                itemId: inventoryId,
                newItem: result.result_item
            });
 
            return result;
 
        } catch (error) {
            EventBus.emit(EventBus.EVENTS.UPGRADE_ATTEMPTED, {
                success: false,
                error: error.message
            });
            throw error;
        } finally {
            this.isProcessing = false;
        }
    }
 
    // Получение доступных целей для апгрейда
    async getUpgradeTargets(inventoryId) {
        try {
            const response = await api.get(`/upgrades/targets/${inventoryId}`);
            return response.data;
        } catch (error) {
            console.error('GameService: ошибка получения целей апгрейда:', error);
            throw error;
        }
    }
 
    // Получение live feed
    async getLiveFeed(limit = 20) {
        try {
            const response = await api.get('/feed/live', { limit });
            return response.data.feed;
        } catch (error) {
            console.error('GameService: ошибка получения live feed:', error);
            return [];
        }
    }
 
    // Получение глобальной статистики
    async getGlobalStats() {
        try {
            const response = await api.get('/stats/global');
            return response.data;
        } catch (error) {
            console.error('GameService: ошибка получения статистики:', error);
            return {};
        }
    }
 
    // Валидация баланса для действия
    validateBalance(requiredAmount, action = 'операции') {
        const currentBalance = State.getBalance();
        if (currentBalance < requiredAmount) {
            throw new Error(`Недостаточно средств для ${action}. Требуется: ${requiredAmount}, доступно: ${currentBalance}`);
        }
        return true;
    }
 
    // Получение информации о редкости предмета
    getRarityInfo(rarity) {
        const rarityMap = {
            'common': {
                name: 'Обычный',
                color: '#ffffff',
                chance: '60%'
            },
            'rare': {
                name: 'Редкий',
                color: '#3b82f6',
                chance: '25%'
            },
            'epic': {
                name: 'Эпический',
                color: '#8b5cf6',
                chance: '10%'
            },
            'legendary': {
                name: 'Легендарный',
                color: '#f59e0b',
                chance: '4%'
            },
            'mythic': {
                name: 'Мифический',
                color: '#ef4444',
                chance: '1%'
            }
        };
 
        return rarityMap[rarity] || rarityMap['common'];
    }
 
    // Форматирование значений
    formatValue(value, type = 'stars') {
        if (type === 'stars') {
            return value.toLocaleString();
        } else if (type === 'ton') {
            return parseFloat(value).toFixed(2);
        }
        return value;
    }
 
    // Очистка состояния сервиса
    reset() {
        this.isProcessing = false;
        this.currentCase = null;
        this.rouletteItems = [];
    }
 
    // Проверка доступности функции
    isFeatureAvailable(feature) {
        const user = State.getUser();
        if (!user) return false;
 
        const restrictions = {
            'case_opening': user.is_active && !user.is_banned,
            'upgrade': user.is_active && !user.is_banned,
            'withdrawal': user.is_active && !user.is_banned,
            'referral': user.is_active
        };
 
        return restrictions[feature] || false;
    }
 }
 
 // Создаем глобальный instance
 window.GameService = new GameService();
 
 // Экспорт класса
 window.GameServiceClass = GameService;