# План разработки CrazyGift - Минимальный код, максимальная модульность

## 🎯 Философия разработки

**Принцип:** Минимальный код с максимальной переиспользуемостью  
**Подход:** Модульная архитектура с четким разделением ответственности  
**Результат:** Легко масштабируемая и поддерживаемая система

---

## 📊 Этапы разработки

### PHASE 1: Архитектурная основа (3 дня)

#### День 1: Инфраструктура и структура
```
project/
├── backend/
│   ├── app/
│   │   ├── core/           # Ядро системы (конфиг, безопасность)
│   │   ├── models/         # SQLAlchemy модели
│   │   ├── schemas/        # Pydantic схемы
│   │   ├── services/       # Бизнес-логика
│   │   ├── api/           # API endpoints
│   │   └── utils/         # Утилиты
│   ├── migrations/        # Alembic миграции
│   └── requirements.txt
├── frontend/
│   ├── components/        # HTML компоненты
│   ├── styles/           # Модульные CSS
│   ├── js/              # Модульный JavaScript
│   ├── assets/          # Статические файлы
│   └── pages/           # HTML страницы
└── docker-compose.yml
```

**Результат:** Работающая среда разработки

#### День 2: Backend основа
```python
# Минимальная архитектура backend
app/
├── main.py              # FastAPI app + роутинг
├── core/
│   ├── config.py        # Настройки (одним файлом)
│   ├── database.py      # DB connection
│   └── security.py      # Auth + validation
├── models.py            # Все модели в одном файле
├── schemas.py           # Все схемы в одном файле
├── services.py          # Вся бизнес-логика
└── utils.py             # Общие утилиты
```

**Принцип минимизации:** Начинаем с монофайлов, разбиваем только при необходимости

#### День 3: Frontend архитектура
```css
/* Модульная CSS архитектура */
styles/
├── base/
│   ├── reset.css        # CSS reset
│   ├── variables.css    # CSS переменные
│   └── typography.css   # Типографика
├── components/
│   ├── buttons.css      # Все кнопки
│   ├── cards.css        # Карточки
│   ├── modals.css       # Модальные окна
│   └── forms.css        # Формы
├── layouts/
│   ├── header.css       # Хедер
│   ├── navigation.css   # Навигация
│   └── grid.css         # Сетки
└── pages/
    ├── main.css         # Главная страница
    ├── case.css         # Страница кейса
    └── profile.css      # Профиль
```

```javascript
// Модульная JS архитектура
js/
├── core/
│   ├── config.js        # Конфигурация
│   ├── api.js           # API клиент
│   ├── auth.js          # Авторизация
│   └── utils.js         # Утилиты
├── components/
│   ├── modal.js         # Модальные окна
│   ├── roulette.js      # Рулетка
│   ├── inventory.js     # Инвентарь
│   └── notification.js  # Уведомления
├── services/
│   ├── gameService.js   # Игровая логика
│   ├── paymentService.js # Платежи
│   └── socketService.js  # WebSocket
└── pages/
    ├── main.js          # Главная
    ├── case.js          # Кейс
    └── profile.js       # Профиль
```

### PHASE 2: Core функциональность (4 дня)

#### День 4: Базовые модели и API
```python
# models.py - Минимальные модели
class User(Base):
    telegram_id = Column(BigInteger, primary_key=True)
    balance = Column(Integer, default=0)
    # ... остальные поля

class Case(Base):
    id = Column(Integer, primary_key=True)
    name = Column(String(100))
    price = Column(Integer)

class Item(Base):
    id = Column(Integer, primary_key=True)
    name = Column(String(100))
    rarity = Column(Enum(RarityType))
    value = Column(Integer)

# services.py - Вся бизнес-логика
class GameService:
    def open_case(self, user_id: int, case_id: int) -> dict
    def upgrade_item(self, user_id: int, item_id: int) -> dict

class PaymentService:
    def create_payment(self, user_id: int, amount: int) -> dict
    def process_webhook(self, data: dict) -> bool

# api.py - Все endpoints
@app.post("/cases/{case_id}/open")
@app.get("/inventory")
@app.post("/payments/create")
```

**Принцип:** Один сервис = одна ответственность, минимум абстракций

#### День 5: Frontend компоненты
```html
<!-- components/modal.html -->
<div class="modal" id="modal-template">
    <div class="modal-overlay"></div>
    <div class="modal-content">
        <div class="modal-header">
            <h3 class="modal-title"></h3>
            <button class="modal-close">×</button>
        </div>
        <div class="modal-body"></div>
        <div class="modal-footer"></div>
    </div>
</div>

<!-- components/case-card.html -->
<div class="case-card" data-case-id="">
    <div class="case-image">
        <img src="" alt="">
    </div>
    <div class="case-info">
        <h3 class="case-title"></h3>
        <div class="case-price">
            <span class="price-amount"></span>
            <img src="assets/icons/star.png" alt="Stars">
        </div>
    </div>
</div>
```

```javascript
// js/core/componentLoader.js - Загрузчик компонентов
class ComponentLoader {
    static async load(componentName, container) {
        const response = await fetch(`/components/${componentName}.html`);
        const html = await response.text();
        container.innerHTML = html;
        return container.querySelector('[data-component]');
    }
    
    static create(componentName, data = {}) {
        // Создание компонента с данными
    }
}
```

#### День 6-7: Игровая механика
```python
# services.py - Расширение игровых сервисов
class RouletteService:
    def generate_sequence(self, case_items: List[Item]) -> List[dict]:
        # Генерация последовательности рулетки
    
    def select_winner(self, items: List[Item]) -> Item:
        # Выбор выигрышного предмета по весам

class InventoryService:
    def add_item(self, user_id: int, item_id: int) -> dict
    def sell_item(self, user_id: int, inventory_id: int) -> dict
    def get_inventory(self, user_id: int, filter_type: str) -> List[dict]
```

```javascript
// js/components/roulette.js
class RouletteComponent {
    constructor(container) {
        this.container = container;
        this.isSpinning = false;
    }
    
    async spin(caseId) {
        // Анимация рулетки
    }
    
    showResult(item) {
        // Показ результата
    }
}
```

### PHASE 3: Платежи и интеграции (2 дня)

#### День 8: Платежная система
```python
# services.py - Платежные сервисы
class TelegramStarsService:
    def create_invoice(self, user_id: int, amount: int) -> dict
    def validate_payment(self, payment_data: dict) -> bool

class TONService:
    def create_payment(self, user_id: int, amount: float) -> dict
    def verify_transaction(self, tx_hash: str) -> bool

# api.py - Платежные endpoints
@app.post("/payments/stars/create")
@app.post("/payments/ton/create")
@app.post("/webhooks/telegram")
@app.post("/webhooks/ton")
```

#### День 9: Frontend платежи
```javascript
// js/services/paymentService.js
class PaymentService {
    static async createStarsPayment(amount) {
        // Создание платежа Stars
    }
    
    static async createTONPayment(amount) {
        // Создание TON платежа
    }
    
    static async processPayment(paymentData) {
        // Обработка платежа
    }
}
```

### PHASE 4: Дополнительные функции (2 дня)

#### День 10: Реферальная система + Live Feed
```python
# services.py - Дополнительные сервисы
class ReferralService:
    def process_signup(self, user_id: int, referral_code: str)
    def calculate_reward(self, referrer_id: int, amount: int)

class LiveFeedService:
    def add_event(self, user_id: int, event_type: str, data: dict)
    def get_recent_events(self, limit: int = 20) -> List[dict]
```

#### День 11: WebSocket + Real-time
```python
# websocket.py - WebSocket handler
class WebSocketManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []
    
    async def broadcast(self, message: dict):
        # Рассылка всем подключенным
    
    async def send_to_user(self, user_id: int, message: dict):
        # Отправка конкретному пользователю
```

### PHASE 5: Тестирование и деплой (2 дня)

#### День 12: Тестирование
```python
# tests/
├── test_auth.py         # Тесты авторизации
├── test_game.py         # Тесты игровой логики
├── test_payments.py     # Тесты платежей
└── test_api.py          # Интеграционные тесты
```

#### День 13: Production готовность
- Docker образы
- Nginx конфигурация
- SSL сертификаты
- Мониторинг
- Деплой

---

## 🏗️ Архитектурные принципы

### 1. Backend: Минимальная модульность
```python
# Принцип: Начинаем с монофайлов, разбиваем по необходимости

# Этап 1: Все в одном файле
main.py          # 200-300 строк

# Этап 2: Логическое разделение
main.py          # FastAPI app + routing
models.py        # Все модели
services.py      # Вся бизнес-логика
schemas.py       # Все схемы

# Этап 3: Разбиение при росте (>500 строк в файле)
services/
├── game.py      # Игровая логика
├── payment.py   # Платежи
└── user.py      # Пользователи
```

### 2. Frontend: Компонентный подход
```html
<!-- Принцип: Переиспользуемые компоненты -->

<!-- pages/main.html -->
<!DOCTYPE html>
<html>
<head>
    <link rel="stylesheet" href="/styles/main.css">
</head>
<body>
    <div id="header-component"></div>
    <div id="cases-grid-component"></div>
    <div id="navigation-component"></div>
    
    <script type="module">
        import { ComponentLoader } from '/js/core/componentLoader.js';
        
        ComponentLoader.load('header', document.getElementById('header-component'));
        ComponentLoader.load('cases-grid', document.getElementById('cases-grid-component'));
    </script>
</body>
</html>
```

### 3. CSS: Утилитарный подход
```css
/* styles/utilities.css - Utility classes */
.flex { display: flex; }
.flex-col { flex-direction: column; }
.justify-center { justify-content: center; }
.items-center { align-items: center; }
.gap-1 { gap: 8px; }
.gap-2 { gap: 16px; }
.p-1 { padding: 8px; }
.p-2 { padding: 16px; }
.rounded { border-radius: 8px; }
.rounded-lg { border-radius: 16px; }

/* Использование */
<div class="flex flex-col items-center gap-2 p-2 rounded-lg">
```

## 🔧 Технические решения для минимизации кода

### 1. Автогенерация CRUD
```python
# utils/crud.py - Генератор CRUD операций
def create_crud_routes(model_class, schema_class):
    """Автогенерация CRUD для модели"""
    
    @app.get(f"/{model_class.__tablename__}")
    def get_all():
        return db.query(model_class).all()
    
    @app.post(f"/{model_class.__tablename__}")
    def create(item: schema_class):
        # Создание
    
    # ... остальные операции

# Использование
create_crud_routes(Case, CaseSchema)
create_crud_routes(Item, ItemSchema)
```

### 2. Декораторы для повторяющейся логики
```python
# utils/decorators.py
def require_balance(amount: int):
    def decorator(func):
        def wrapper(*args, **kwargs):
            # Проверка баланса
            return func(*args, **kwargs)
        return wrapper
    return decorator

def log_game_action(action_type: str):
    def decorator(func):
        def wrapper(*args, **kwargs):
            # Логирование действия
            return func(*args, **kwargs)
        return wrapper
    return decorator

# Использование
@require_balance(150)
@log_game_action("case_opening")
def open_case(user_id: int, case_id: int):
    pass
```

### 3. Frontend: Система событий
```javascript
// js/core/eventBus.js - Центральная система событий
class EventBus {
    static events = {};
    
    static on(event, callback) {
        if (!this.events[event]) this.events[event] = [];
        this.events[event].push(callback);
    }
    
    static emit(event, data) {
        if (this.events[event]) {
            this.events[event].forEach(callback => callback(data));
        }
    }
}

// Использование вместо прямых вызовов
EventBus.emit('balance.updated', { newBalance: 1500 });
EventBus.on('balance.updated', (data) => updateBalanceDisplay(data.newBalance));
```

## 📈 Расширяемость и масштабирование

### 1. Plugin система для новых игр
```python
# plugins/
├── base_game.py         # Базовый класс игры
├── cases_game.py        # Текущая игра с кейсами
└── slots_game.py        # Будущая игра слоты

class BaseGame:
    def get_routes(self) -> List[APIRoute]:
        # Возвращает роуты для игры
    
    def get_models(self) -> List[Base]:
        # Возвращает модели для игры

# main.py
from plugins import CasesGame, SlotsGame

games = [CasesGame(), SlotsGame()]
for game in games:
    app.include_router(game.get_router())
```

### 2. Модульная система компонентов
```javascript
// js/core/moduleSystem.js
class ModuleSystem {
    static modules = new Map();
    
    static register(name, module) {
        this.modules.set(name, module);
    }
    
    static get(name) {
        return this.modules.get(name);
    }
    
    static async loadModule(name) {
        const module = await import(`/js/modules/${name}.js`);
        this.register(name, module);
        return module;
    }
}

// Динамическая загрузка функций
const upgradeModule = await ModuleSystem.loadModule('upgrade');
upgradeModule.showUpgradeModal(item);
```

## 🎯 Метрики успеха

**Код:** 
- Backend: < 2000 строк основного кода
- Frontend: < 1500 строк JS кода
- CSS: < 1000 строк стилей

**Производительность:**
- API response: < 200ms
- Загрузка страницы: < 2s
- Bundle size: < 500KB

**Поддерживаемость:**
- Новый разработчик может внести изменения за 1 день
- Добавление новой игры: < 100 строк кода
- 90%+ переиспользование компонентов

Этот план обеспечивает минимальное количество кода при максимальной функциональности и готовности к расширению.