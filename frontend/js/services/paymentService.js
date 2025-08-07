// js/services/paymentService.js - Управление платежами
class PaymentService {
    constructor() {
        this.activePayment = null;
        this.paymentWindow = null;
        this.tonConnector = null;
        this.initTonConnect();
    }

    // Инициализация TON Connect
    initTonConnect() {
        try {
            if (window.TonConnectUI) {
                this.tonConnector = new window.TonConnectUI({
                    manifestUrl: '/tonconnect-manifest.json',
                    buttonRootId: null
                });

                this.tonConnector.onStatusChange(wallet => {
                    EventBus.emit('ton:status_changed', { wallet });
                    if (wallet) {
                        State.set('wallet.ton', {
                            address: wallet.account.address,
                            chain: wallet.account.chain,
                            connected: true
                        });
                    } else {
                        State.set('wallet.ton', { connected: false });
                    }
                });
            }
        } catch (error) {
            console.warn('PaymentService: TON Connect недоступен:', error);
        }
    }

    // Создание платежа Telegram Stars
    async createStarsPayment(amount) {
        try {
            EventBus.emit(EventBus.EVENTS.PAYMENT_STARTED, { 
                method: 'telegram_stars', 
                amount 
            });

            const response = await api.post('/payments/stars/create', {
                amount: parseInt(amount)
            });

            const payment = response.data.payment;
            this.activePayment = payment;

            // Открываем Telegram инвойс
            if (window.Telegram?.WebApp?.openInvoice) {
                window.Telegram.WebApp.openInvoice(payment.payment_url, (status) => {
                    this.handleTelegramPaymentCallback(payment.id, status);
                });
            } else {
                // Fallback для тестирования
                window.open(payment.payment_url, '_blank');
            }

            return payment;

        } catch (error) {
            EventBus.emit(EventBus.EVENTS.PAYMENT_FAILED, { 
                method: 'telegram_stars', 
                amount, 
                error: error.message 
            });
            throw error;
        }
    }

    // Обработка callback от Telegram платежа
    handleTelegramPaymentCallback(paymentId, status) {
        if (status === 'paid') {
            this.handlePaymentSuccess(paymentId, 'telegram_stars');
        } else if (status === 'cancelled') {
            this.handlePaymentCancelled(paymentId, 'telegram_stars');
        } else if (status === 'failed') {
            this.handlePaymentFailed(paymentId, 'telegram_stars', 'Payment failed');
        }
    }

    // Создание TON платежа
    async createTonPayment(amount) {
        try {
            if (!this.tonConnector) {
                throw new Error('TON Connect не инициализирован');
            }

            const wallet = this.tonConnector.wallet;
            if (!wallet) {
                await this.connectTonWallet();
            }

            EventBus.emit(EventBus.EVENTS.PAYMENT_STARTED, { 
                method: 'ton', 
                amount 
            });

            const response = await api.post('/payments/ton/create', {
                amount: parseFloat(amount),
                wallet_address: wallet.account.address
            });

            const payment = response.data.payment;
            this.activePayment = payment;

            // Создаем TON транзакцию
            const transaction = {
                validUntil: Math.floor(Date.now() / 1000) + 300, // 5 минут
                messages: [{
                    address: payment.recipient_address,
                    amount: payment.amount_nano,
                    payload: payment.payload
                }]
            };

            const result = await this.tonConnector.sendTransaction(transaction);
            
            // Проверяем результат транзакции
            await this.verifyTonTransaction(payment.id, result.boc);

            return payment;

        } catch (error) {
            EventBus.emit(EventBus.EVENTS.PAYMENT_FAILED, { 
                method: 'ton', 
                amount, 
                error: error.message 
            });
            throw error;
        }
    }

    // Подключение TON кошелька
    async connectTonWallet() {
        try {
            if (!this.tonConnector) {
                throw new Error('TON Connect не доступен');
            }

            await this.tonConnector.openModal();
            
            // Ждем подключения
            return new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                    reject(new Error('Timeout подключения кошелька'));
                }, 30000);

                const unsubscribe = this.tonConnector.onStatusChange(wallet => {
                    if (wallet) {
                        clearTimeout(timeout);
                        unsubscribe();
                        resolve(wallet);
                    }
                });
            });

        } catch (error) {
            console.error('PaymentService: ошибка подключения TON кошелька:', error);
            throw error;
        }
    }

    // Отключение TON кошелька
    async disconnectTonWallet() {
        try {
            if (this.tonConnector) {
                await this.tonConnector.disconnect();
            }
            State.set('wallet.ton', { connected: false });
        } catch (error) {
            console.error('PaymentService: ошибка отключения TON кошелька:', error);
        }
    }

    // Верификация TON транзакции
    async verifyTonTransaction(paymentId, boc) {
        try {
            const response = await api.post(`/payments/ton/verify`, {
                payment_id: paymentId,
                boc: boc
            });

            if (response.data.success) {
                this.handlePaymentSuccess(paymentId, 'ton');
            } else {
                this.handlePaymentFailed(paymentId, 'ton', 'Transaction verification failed');
            }

            return response.data;

        } catch (error) {
            this.handlePaymentFailed(paymentId, 'ton', error.message);
            throw error;
        }
    }

    // Обработка успешного платежа
    handlePaymentSuccess(paymentId, method) {
        // Обновляем баланс с сервера
        this.refreshBalance();

        EventBus.emit(EventBus.EVENTS.PAYMENT_SUCCESS, { 
            paymentId, 
            method 
        });

        this.activePayment = null;
    }

    // Обработка отмененного платежа
    handlePaymentCancelled(paymentId, method) {
        EventBus.emit(EventBus.EVENTS.PAYMENT_FAILED, { 
            paymentId, 
            method, 
            error: 'Payment cancelled by user' 
        });

        this.activePayment = null;
    }

    // Обработка неудачного платежа
    handlePaymentFailed(paymentId, method, error) {
        EventBus.emit(EventBus.EVENTS.PAYMENT_FAILED, { 
            paymentId, 
            method, 
            error 
        });

        this.activePayment = null;
    }

    // Обновление баланса с сервера
    async refreshBalance() {
        try {
            const response = await api.get('/users/profile');
            const newBalance = response.data.user.balance;
            
            State.setBalance(newBalance);
            EventBus.emit(EventBus.EVENTS.BALANCE_UPDATED, { 
                balance: newBalance 
            });

        } catch (error) {
            console.error('PaymentService: ошибка обновления баланса:', error);
        }
    }

    // Получение истории платежей
    async getPaymentHistory(limit = 20, offset = 0) {
        try {
            const response = await api.get('/payments/history', { 
                limit, 
                offset 
            });
            return response.data.transactions;
        } catch (error) {
            console.error('PaymentService: ошибка получения истории платежей:', error);
            return [];
        }
    }

    // Получение статуса платежа
    async getPaymentStatus(paymentId) {
        try {
            const response = await api.get(`/payments/${paymentId}/status`);
            return response.data.payment;
        } catch (error) {
            console.error('PaymentService: ошибка получения статуса платежа:', error);
            return null;
        }
    }

    // Проверка доступности методов оплаты
    getAvailablePaymentMethods() {
        const methods = [];

        // Telegram Stars всегда доступны в WebApp
        if (window.Telegram?.WebApp) {
            methods.push({
                id: 'telegram_stars',
                name: 'Telegram Stars',
                icon: '/assets/icons/star_icon.png',
                available: true
            });
        }

        // TON доступен если есть TON Connect
        methods.push({
            id: 'ton',
            name: 'TON Wallet',
            icon: '/assets/icons/ton_icon.png',
            available: !!this.tonConnector
        });

        return methods;
    }

    // Валидация суммы платежа
    validatePaymentAmount(amount, method) {
        const limits = {
            'telegram_stars': { min: 10, max: 100000 },
            'ton': { min: 0.1, max: 1000 }
        };

        const limit = limits[method];
        if (!limit) {
            throw new Error('Неподдерживаемый метод оплаты');
        }

        if (amount < limit.min) {
            throw new Error(`Минимальная сумма: ${limit.min}`);
        }

        if (amount > limit.max) {
            throw new Error(`Максимальная сумма: ${limit.max}`);
        }

        return true;
    }

    // Конвертация валют
    convertCurrency(amount, from, to) {
        const rates = {
            'stars_to_ton': 0.01,  // 1 star = 0.01 TON
            'ton_to_stars': 100    // 1 TON = 100 stars
        };

        const key = `${from}_to_${to}`;
        const rate = rates[key];

        if (!rate) {
            throw new Error('Неподдерживаемая пара валют');
        }

        return amount * rate;
    }

    // Форматирование суммы для отображения
    formatAmount(amount, currency) {
        if (currency === 'stars') {
            return amount.toLocaleString();
        } else if (currency === 'ton') {
            return parseFloat(amount).toFixed(2);
        }
        return amount.toString();
    }

    // Получение комиссии для метода
    getPaymentFee(amount, method) {
        const fees = {
            'telegram_stars': 0,     // Без комиссии
            'ton': amount * 0.01     // 1% комиссия
        };

        return fees[method] || 0;
    }

    // Очистка состояния
    reset() {
        this.activePayment = null;
        if (this.paymentWindow) {
            this.paymentWindow.close();
            this.paymentWindow = null;
        }
    }

    // Проверка статуса TON кошелька
    getTonWalletStatus() {
        const walletState = State.get('wallet.ton');
        return {
            connected: walletState?.connected || false,
            address: walletState?.address || null,
            chain: walletState?.chain || null
        };
    }
}

// Создаем глобальный instance
window.PaymentService = new PaymentService();

// Экспорт класса
window.PaymentServiceClass = PaymentService;