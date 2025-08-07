// js/core/api.js - Универсальный API клиент
class ApiClient {
    constructor() {
        this.baseURL = '/api/v1';
        this.token = null;
        this.retryAttempts = 3;
        this.retryDelay = 1000;
    }

    setToken(token) {
        this.token = token;
        localStorage.setItem('auth_token', token);
    }

    getToken() {
        if (!this.token) {
            this.token = localStorage.getItem('auth_token');
        }
        return this.token;
    }

    clearToken() {
        this.token = null;
        localStorage.removeItem('auth_token');
    }

    // Основной метод для HTTP запросов
    async request(endpoint, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const config = {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        };

        // Добавляем токен авторизации
        const token = this.getToken();
        if (token) {
            config.headers.Authorization = `Bearer ${token}`;
        }

        // Добавляем Telegram WebApp данные
        if (window.Telegram?.WebApp?.initData) {
            config.headers['X-Telegram-Init-Data'] = window.Telegram.WebApp.initData;
        }

        for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
            try {
                const response = await fetch(url, config);
                
                // Обновляем токен если получен новый
                const newToken = response.headers.get('X-New-Token');
                if (newToken) {
                    this.setToken(newToken);
                }

                if (!response.ok) {
                    const error = await this.handleError(response);
                    throw error;
                }

                const data = await response.json();
                return data;

            } catch (error) {
                if (attempt === this.retryAttempts || !this.shouldRetry(error)) {
                    throw error;
                }
                
                await this.delay(this.retryDelay * attempt);
            }
        }
    }

    async handleError(response) {
        try {
            const errorData = await response.json();
            
            // Обработка специфичных ошибок
            if (response.status === 401) {
                this.clearToken();
                EventBus.emit('auth:required');
            }

            return new ApiError(
                errorData.error?.message || 'Request failed',
                response.status,
                errorData.error?.code
            );
        } catch {
            return new ApiError(`HTTP ${response.status}`, response.status);
        }
    }

    shouldRetry(error) {
        // Повторяем только сетевые ошибки и 5xx коды
        return error.name === 'TypeError' || 
               (error.status >= 500 && error.status < 600);
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // HTTP методы
    async get(endpoint, params = {}) {
        const url = new URL(endpoint, this.baseURL);
        Object.keys(params).forEach(key => {
            if (params[key] !== undefined) {
                url.searchParams.append(key, params[key]);
            }
        });

        return this.request(url.pathname + url.search);
    }

    async post(endpoint, data = {}) {
        return this.request(endpoint, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }

    async put(endpoint, data = {}) {
        return this.request(endpoint, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
    }

    async delete(endpoint) {
        return this.request(endpoint, {
            method: 'DELETE'
        });
    }

    // Загрузка файлов
    async upload(endpoint, formData) {
        return this.request(endpoint, {
            method: 'POST',
            body: formData,
            headers: {} // Убираем Content-Type для FormData
        });
    }
}

// Кастомный класс ошибок API
class ApiError extends Error {
    constructor(message, status, code) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
    }
}

// Экспорт singleton instance
window.api = new ApiClient();

// Экспорт классов
window.ApiClient = ApiClient;
window.ApiError = ApiError;