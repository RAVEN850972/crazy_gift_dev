// js/app.js - Главный файл инициализации приложения
class CrazyGiftApp {
    constructor() {
        this.isInitialized = false;
        this.version = '1.0.0';
        this.initStartTime = Date.now();
    }

    async init() {
        if (this.isInitialized) {
            console.warn('CrazyGiftApp уже инициализировано');
            return;
        }

        console.log('🚀 Инициализация CrazyGift App v' + this.version);

        try {
            // 1. Инициализируем базовые системы
            await this.initCoreSystems();

            // 2. Инициализируем Telegram WebApp
            this.initTelegramWebApp();

            // 3. Инициализируем аутентификацию
            await this.initAuth();

            // 4. Инициализируем сервисы
            await this.initServices();

            // 5. Настраиваем глобальные обработчики
            this.setupGlobalHandlers();

            // 6. Предзагружаем критичные компоненты
            await this.preloadComponents();

            // 7. Финализируем инициализацию
            this.finalizeInit();

            console.log(`✅ CrazyGift App инициализирован за ${Date.now() - this.initStartTime}ms`);

        } catch (error) {
            console.error('❌ Ошибка инициализации приложения:', error);
            this.handleInitError(error);
        }
    }

    async initCoreSystems() {
        console.log('🔧 Инициализация базовых систем...');

        // Проверяем поддержку браузера
        this.checkBrowserSupport();

        // Инициализируем EventBus (уже создан глобально)
        if (!window.EventBus) {
            throw new Error('EventBus не инициализирован');
        }

        // Инициализируем State Manager (уже создан глобально)
        if (!window.State) {
            throw new Error('State Manager не инициализирован');
        }

        // Инициализируем API Client (уже создан глобально)
        if (!window.api) {
            throw new Error('API Client не инициализирован');
        }

        // Устанавливаем базовый URL для API
        const isProduction = window.location.hostname !== 'localhost';
        window.api.baseURL = isProduction ? '/api/v1' : 'http://localhost:8000/api/v1';

        console.log('✅ Базовые системы инициализированы');
    }

    initTelegramWebApp() {
        console.log('📱 Инициализация Telegram WebApp...');

        if (window.Telegram?.WebApp) {
            const tg = window.Telegram.WebApp;
            
            // Базовая инициализация
            tg.ready();
            tg.expand();

            // Устанавливаем тему
            this.applyTelegramTheme(tg.themeParams);

            // Настраиваем кнопки
            this.setupTelegramButtons(tg);

            // Обработчики событий
            this.setupTelegramEventHandlers(tg);

            console.log(`✅ Telegram WebApp v${tg.version} инициализирован`);
        } else {
            console.warn('⚠️ Telegram WebApp API недоступен');
            this.setupFallbackMode();
        }
    }

    applyTelegramTheme(themeParams) {
        if (!themeParams) return;

        const root = document.documentElement;
        
        // Применяем цвета темы Telegram
        if (themeParams.bg_color) {
            root.style.setProperty('--tg-bg-color', themeParams.bg_color);
        }
        
        if (themeParams.text_color) {
            root.style.setProperty('--tg-text-color', themeParams.text_color);
        }

        if (themeParams.button_color) {
            root.style.setProperty('--tg-button-color', themeParams.button_color);
        }

        // Адаптируем наши переменные под тему
        if (themeParams.bg_color && this.isLightColor(themeParams.bg_color)) {
            document.body.classList.add('light-theme');
        }
    }

    setupTelegramButtons(tg) {
        // BackButton показываем только на внутренних страницах
        const currentPath = window.location.pathname;
        const isMainPage = currentPath === '/' || currentPath === '/index.html';
        
        if (!isMainPage && tg.BackButton) {
            tg.BackButton.show();
        }

        // MainButton скрываем по умолчанию
        if (tg.MainButton) {
            tg.MainButton.hide();
        }
    }

    setupTelegramEventHandlers(tg) {
        // Обработчик кнопки назад
        if (tg.BackButton) {
            tg.BackButton.onClick(() => {
                EventBus.emit('telegram:back_button_clicked');
            });
        }

        // Обработчик закрытия приложения
        tg.onEvent('viewportChanged', () => {
            EventBus.emit('telegram:viewport_changed', {
                height: tg.viewportHeight,
                isExpanded: tg.isExpanded
            });
        });

        // Обработчик темы
        tg.onEvent('themeChanged', () => {
            this.applyTelegramTheme(tg.themeParams);
            EventBus.emit('telegram:theme_changed', tg.themeParams);
        });
    }

    setupFallbackMode() {
        console.log('🌐 Режим fallback для браузера');
        
        // Добавляем класс для стилизации
        document.body.classList.add('fallback-mode');
        
        // Симулируем пользователя для тестирования
        State.setUser({
            id: 999999999,
            first_name: 'Test',
            username: 'testuser',
            language_code: 'ru'
        });
    }

    async initAuth() {
        console.log('🔐 Инициализация аутентификации...');

        try {
            // Проверяем сохраненный токен
            const savedToken = localStorage.getItem('auth_token');
            if (savedToken) {
                window.api.setToken(savedToken);
            }

            // Если есть Telegram данные, пытаемся авторизоваться
            if (window.Telegram?.WebApp?.initData) {
                await this.authenticateWithTelegram();
            } else if (!savedToken) {
                // В режиме разработки создаем тестового пользователя
                await this.createTestUser();
            }

        } catch (error) {
            console.warn('⚠️ Ошибка аутентификации:', error);
            // Продолжаем работу без аутентификации
        }
    }

    async authenticateWithTelegram() {
        try {
            const initData = window.Telegram.WebApp.initData;
            const response = await window.api.post('/auth/login', {
                init_data: initData
            });

            if (response.success) {
                // Сохраняем токен и пользователя
                window.api.setToken(response.data.token);
                State.setUser(response.data.user);
                State.setBalance(response.data.user.balance);

                console.log('✅ Аутентификация успешна');
                EventBus.emit(EventBus.EVENTS.AUTH_SUCCESS, response.data.user);
            }

        } catch (error) {
            console.error('Ошибка аутентификации Telegram:', error);
            EventBus.emit(EventBus.EVENTS.AUTH_FAILED, error);
            throw error;
        }
    }

    async createTestUser() {
        // Создаем тестового пользователя для разработки
        const testUser = {
            telegram_id: 999999999,
            first_name: 'Test User',
            username: 'testuser',
            balance: 1451
        };

        State.setUser(testUser);
        State.setBalance(testUser.balance);
        
        console.log('🧪 Создан тестовый пользователь');
    }

    async initServices() {
        console.log('⚙️ Инициализация сервисов...');

        try {
            // GameService уже инициализирован глобально
            if (window.GameService) {
                console.log('✅ GameService готов');
            }

            // PaymentService уже инициализирован глобально
            if (window.PaymentService) {
                console.log('✅ PaymentService готов');
            }

            // Инициализируем WebSocket (если нужен)
            await this.initWebSocket();

        } catch (error) {
            console.warn('⚠️ Ошибка инициализации сервисов:', error);
        }
    }

    async initWebSocket() {
        // TODO: Инициализация WebSocket для real-time обновлений
        console.log('🔌 WebSocket будет добавлен позже');
    }

    setupGlobalHandlers() {
        console.log('🌐 Настройка глобальных обработчиков...');

        // Обработчик ошибок
        window.addEventListener('error', (event) => {
            console.error('Global error:', event.error);
            this.handleGlobalError(event.error);
        });

        // Обработчик необработанных промисов
        window.addEventListener('unhandledrejection', (event) => {
            console.error('Unhandled promise rejection:', event.reason);
            this.handleGlobalError(event.reason);
        });

        // Обработчик изменения видимости страницы
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                EventBus.emit('app:hidden');
            } else {
                EventBus.emit('app:visible');
            }
        });

        // Обработчик изменения размера окна
        window.addEventListener('resize', this.debounce(() => {
            EventBus.emit('app:resize', {
                width: window.innerWidth,
                height: window.innerHeight
            });
        }, 250));

        // Глобальные события EventBus
        EventBus.on(EventBus.EVENTS.AUTH_REQUIRED, () => {
            this.handleAuthRequired();
        });

        EventBus.on('notification:show', (data) => {
            this.showNotification(data.message, data.type);
        });

        console.log('✅ Глобальные обработчики настроены');
    }

    async preloadComponents() {
        console.log('📦 Предзагрузка компонентов...');

        try {
            // Предзагружаем критичные компоненты
            const criticalComponents = [
                'header',
                'navigation', 
                'modal',
                'loading'
            ];

            await ComponentLoader.preload(criticalComponents);
            console.log('✅ Критичные компоненты предзагружены');

        } catch (error) {
            console.warn('⚠️ Ошибка предзагрузки компонентов:', error);
        }
    }

    finalizeInit() {
        // Помечаем как инициализированное
        this.isInitialized = true;

        // Убираем loading screen если есть
        const loadingScreen = document.getElementById('app-loading');
        if (loadingScreen) {
            loadingScreen.classList.add('hidden');
        }

        // Показываем основной контент
        document.body.classList.add('app-ready');

        // Эмитим событие готовности
        EventBus.emit('app:ready');

        // Аналитика инициализации
        this.trackInitialization();
    }

    // Утилиты
    checkBrowserSupport() {
        const requiredFeatures = [
            'fetch',
            'Promise',
            'localStorage',
            'addEventListener'
        ];

        const unsupported = requiredFeatures.filter(feature => {
            return !(feature in window) && !(feature in window.constructor.prototype);
        });

        if (unsupported.length > 0) {
            throw new Error(`Неподдерживаемый браузер. Отсутствуют: ${unsupported.join(', ')}`);
        }
    }

    isLightColor(color) {
        // Простая проверка светлого цвета
        const hex = color.replace('#', '');
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        const brightness = ((r * 299) + (g * 587) + (b * 114)) / 1000;
        return brightness > 155;
    }

    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }

    handleInitError(error) {
        console.error('Критическая ошибка инициализации:', error);
        
        // Показываем пользователю ошибку
        document.body.innerHTML = `
            <div class="error-screen flex flex-col items-center justify-center min-h-screen p-8 text-center">
                <div class="mb-6">
                    <div class="text-6xl mb-4">⚠️</div>
                    <h1 class="text-2xl font-bold text-primary mb-2">Ошибка загрузки</h1>
                    <p class="text-secondary">Не удалось инициализировать приложение</p>
                </div>
                <button onclick="window.location.reload()" class="btn btn--primary">
                    Перезагрузить
                </button>
            </div>
        `;
    }

    handleGlobalError(error) {
        console.error('Глобальная ошибка:', error);
        
        // Не показываем все ошибки пользователю, только критичные
        if (error.name === 'ChunkLoadError' || error.message?.includes('Loading chunk')) {
            this.showNotification('Ошибка загрузки. Попробуйте обновить страницу.', 'error');
        }
    }

    handleAuthRequired() {
        console.log('Требуется аутентификация');
        
        // Очищаем данные и перенаправляем
        State.reset();
        window.api.clearToken();
        
        // В Telegram WebApp просто перезагружаем
        if (window.Telegram?.WebApp) {
            window.location.reload();
        } else {
            window.location.href = '/login.html';
        }
    }

    showNotification(message, type = 'info') {
        // Простая система уведомлений
        const notification = document.createElement('div');
        notification.className = `notification notification--${type} fixed top-5 right-5 z-1000 px-4 py-3 rounded-lg text-white font-medium max-w-sm transform transition-transform`;
        notification.textContent = message;

        // Стили по типу
        const styles = {
            'info': 'bg-blue-500',
            'success': 'bg-green-500', 
            'error': 'bg-red-500',
            'warning': 'bg-yellow-500'
        };
        
        notification.classList.add(styles[type] || styles.info);
        notification.style.transform = 'translateX(100%)';

        document.body.appendChild(notification);

        // Анимация появления
        setTimeout(() => {
            notification.style.transform = 'translateX(0)';
        }, 100);

        // Автоскрытие
        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (document.body.contains(notification)) {
                    document.body.removeChild(notification);
                }
            }, 300);
        }, 4000);

        // Закрытие по клику
        notification.onclick = () => {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                if (document.body.contains(notification)) {
                    document.body.removeChild(notification);
                }
            }, 300);
        };
    }

    trackInitialization() {
        // Базовая аналитика
        const initTime = Date.now() - this.initStartTime;
        const userAgent = navigator.userAgent;
        const isTelegram = !!window.Telegram?.WebApp;
        
        console.log('📊 Аналитика инициализации:', {
            initTime,
            userAgent: userAgent.substr(0, 100),
            isTelegram,
            version: this.version,
            timestamp: new Date().toISOString()
        });

        // Отправляем на сервер (если нужно)
        this.sendAnalytics({
            event: 'app_initialized',
            duration: initTime,
            is_telegram: isTelegram,
            version: this.version
        });
    }

    async sendAnalytics(data) {
        try {
            // Отправляем аналитику без ожидания ответа
            window.api.post('/analytics/track', data).catch(() => {
                // Игнорируем ошибки аналитики
            });
        } catch {
            // Игнорируем ошибки аналитики
        }
    }

    // Публичные методы
    getVersion() {
        return this.version;
    }

    isReady() {
        return this.isInitialized;
    }

    restart() {
        console.log('🔄 Перезапуск приложения...');
        window.location.reload();
    }

    // Методы для отладки
    getState() {
        return {
            isInitialized: this.isInitialized,
            version: this.version,
            initTime: Date.now() - this.initStartTime,
            user: State.getUser(),
            balance: State.getBalance()
        };
    }

    clearCache() {
        console.log('🗑️ Очистка кеша...');
        
        // Очищаем localStorage
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith('state_') || key.startsWith('game_')) {
                localStorage.removeItem(key);
            }
        });

        // Очищаем кеш компонентов
        if (window.ComponentLoader) {
            ComponentLoader.clearCache();
        }

        this.showNotification('Кеш очищен', 'success');
    }
}

// Автоинициализация приложения
document.addEventListener('DOMContentLoaded', async () => {
    // Создаем экземпляр приложения
    window.CrazyGift = new CrazyGiftApp();
    
    try {
        // Инициализируем
        await window.CrazyGift.init();
    } catch (error) {
        console.error('Ошибка автоинициализации:', error);
    }
});

// Глобальные утилиты для отладки
window.debugApp = () => {
    console.log('🐛 Debug Info:', window.CrazyGift?.getState());
};

window.clearAppCache = () => {
    window.CrazyGift?.clearCache();
};

window.restartApp = () => {
    window.CrazyGift?.restart();
};

// Экспорт класса
window.CrazyGiftApp = CrazyGiftApp;