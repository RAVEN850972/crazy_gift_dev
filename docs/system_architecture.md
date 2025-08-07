# System Architecture Diagram
## CrazyGift - Telegram WebApp Casino

```mermaid
graph TB
    subgraph "Client Layer"
        TG[Telegram App]
        WA[WebApp Frontend]
        TG --> WA
    end

    subgraph "CDN & Load Balancer"
        CDN[CloudFlare CDN]
        LB[Load Balancer]
        CDN --> LB
    end

    subgraph "Application Layer"
        API[FastAPI Server]
        WS[WebSocket Handler]
        BG[Background Tasks]
        
        LB --> API
        LB --> WS
        API --> BG
    end

    subgraph "Business Logic"
        AUTH[Auth Service]
        GAME[Game Engine]
        PAY[Payment Service]
        REF[Referral Service]
        NOTIF[Notification Service]
        
        API --> AUTH
        API --> GAME
        API --> PAY
        API --> REF
        API --> NOTIF
    end

    subgraph "Data Layer"
        DB[(PostgreSQL)]
        REDIS[(Redis Cache)]
        FILES[File Storage]
        
        AUTH --> DB
        GAME --> DB
        PAY --> DB
        REF --> DB
        
        API --> REDIS
        WS --> REDIS
        CDN --> FILES
    end

    subgraph "External Services"
        TGAPI[Telegram Bot API]
        TONAPI[TON Connect API]
        STARS[Telegram Stars API]
        MONITOR[Monitoring Tools]
        
        PAY --> TGAPI
        PAY --> TONAPI
        PAY --> STARS
        NOTIF --> TGAPI
        
        API --> MONITOR
        DB --> MONITOR
    end

    subgraph "Admin Panel"
        ADMIN[Admin Dashboard]
        ADMIN --> API
    end

    WA --> API
    WA --> WS
```

## Архитектурные компоненты

### 1. Client Layer (Клиентский слой)

#### Telegram WebApp Frontend
- **Технологии**: Vanilla HTML/CSS/JavaScript
- **Особенности**: 
  - Mobile-first responsive дизайн
  - PWA с offline capabilities
  - Telegram WebApp SDK интеграция
  - Real-time обновления через WebSocket

#### Telegram App Integration
- Работа внутри Telegram клиента
- Использование Telegram WebApp API
- Авто-авторизация через Telegram данные

### 2. Infrastructure Layer (Инфраструктурный слой)

#### CDN (Content Delivery Network)
- **CloudFlare** для статических ресурсов
- Кеширование изображений кейсов и предметов
- Глобальное распределение контента
- DDoS защита

#### Load Balancer
- Распределение нагрузки между серверами
- Health checks для auto-scaling
- SSL termination
- Rate limiting на уровне инфраструктуры

### 3. Application Layer (Слой приложения)

#### FastAPI Server
```python
# Основная архитектура
app/
├── main.py              # FastAPI приложение
├── dependencies/        # Dependency injection
├── middleware/          # Кастомные middleware
├── routers/            # API endpoints
└── core/               # Конфигурация
```

**Основные роутеры:**
- `/auth` - Аутентификация
- `/cases` - Кейсы и открытие
- `/inventory` - Инвентарь пользователя
- `/payments` - Платежная система
- `/referrals` - Реферальная программа
- `/admin` - Административный API

#### WebSocket Handler
- Real-time уведомления
- Live feed обновления
- Изменения баланса
- Системные сообщения

#### Background Tasks
- Обработка платежей
- Генерация live feed
- Отправка уведомлений
- Аналитика и статистика

### 4. Business Logic Layer (Слой бизнес-логики)

#### Auth Service
```python
class AuthService:
    def validate_telegram_data(self, init_data: str) -> bool
    def create_or_get_user(self, telegram_user: dict) -> User
    def generate_jwt_token(self, user: User) -> str
    def verify_jwt_token(self, token: str) -> User
```

#### Game Engine
```python
class GameEngine:
    def open_case(self, user_id: int, case_id: int) -> CaseOpenResult
    def calculate_roulette_sequence(self, case_items: List[Item]) -> List[RouletteItem]
    def select_winning_item(self, items: List[Item]) -> Item
    def process_upgrade_attempt(self, from_item: Item, to_item: Item) -> UpgradeResult
```

#### Payment Service
```python
class PaymentService:
    def create_telegram_stars_payment(self, amount: int) -> PaymentInfo
    def create_ton_payment(self, amount: int) -> PaymentInfo
    def process_webhook(self, provider: str, data: dict) -> bool
    def validate_payment(self, payment_id: str) -> PaymentStatus
```

#### Referral Service
```python
class ReferralService:
    def generate_referral_code(self) -> str
    def process_referral_signup(self, referrer_code: str, new_user: User)
    def calculate_referral_reward(self, deposit_amount: int) -> int
    def withdraw_referral_balance(self, user_id: int) -> bool
```

### 5. Data Layer (Слой данных)

#### PostgreSQL Database
- **Основная БД** для persistent данных
- ACID транзакции для критических операций
- Индексы для оптимизации запросов
- Репликация master-slave

#### Redis Cache
- **Сессии** пользователей
- **Кеш** частых запросов
- **Pub/Sub** для WebSocket уведомлений
- **Rate limiting** counters

#### File Storage
- Изображения кейсов и предметов
- Логи приложения
- Backup файлы базы данных

### 6. External Services Integration

#### Telegram Bot API
- Отправка уведомлений
- Обработка webhook'ов
- Валидация WebApp данных

#### TON Connect API
- Подключение TON кошельков
- Обработка TON транзакций
- Валидация блокчейн операций

#### Telegram Stars API
- Создание инвойсов
- Обработка платежей
- Webhook уведомления

### 7. Monitoring & Observability

#### Logging Stack
- **Structured Logging** (JSON format)
- **Log Aggregation** через ELK Stack
- **Error Tracking** через Sentry
- **Performance Monitoring**

#### Metrics & Alerting
- **Prometheus** для метрик
- **Grafana** для дашбордов
- **AlertManager** для уведомлений
- **Health Checks** endpoints

### 8. Security Architecture

#### Authentication Flow
```mermaid
sequenceDiagram
    participant TG as Telegram
    participant WA as WebApp
    participant API as FastAPI
    participant DB as Database

    TG->>WA: Launch WebApp
    WA->>TG: Get initData
    WA->>API: POST /auth/login + initData
    API->>API: Validate HMAC signature
    API->>DB: Create/Update user
    API->>WA: Return JWT token
    WA->>API: Subsequent requests with JWT
```

#### Data Security
- **Encryption at rest** для чувствительных данных
- **TLS 1.3** для всех соединений
- **JWT tokens** с коротким TTL
- **Rate limiting** на всех endpoints
- **Input validation** и sanitization

### 9. Deployment Architecture

#### Containerization
```dockerfile
# API Container
FROM python:3.11-slim
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
CMD ["uvicorn", "main:app", "--host", "0.0.0.0"]
```

#### Docker Compose Structure
```yaml
services:
  api:
    image: crazygift-api
    environment:
      - DATABASE_URL=postgresql://...
      - REDIS_URL=redis://...
    depends_on:
      - db
      - redis
  
  db:
    image: postgres:15
    volumes:
      - postgres_data:/var/lib/postgresql/data
  
  redis:
    image: redis:7-alpine
  
  nginx:
    image: nginx
    ports:
      - "80:80"
      - "443:443"
```

### 10. Scalability Considerations

#### Horizontal Scaling
- **Stateless API** servers
- **Session storage** в Redis
- **Database connection pooling**
- **Load balancing** через nginx

#### Performance Optimization
- **Database indexing** стратегия
- **Query optimization** и N+1 решения
- **Caching strategy** на разных уровнях
- **Async processing** для heavy операций

#### Auto-scaling Triggers
- CPU utilization > 70%
- Memory usage > 80%
- Request latency > 500ms
- Queue length > 100

### 11. Disaster Recovery

#### Backup Strategy
- **Database backups** каждые 6 часов
- **Point-in-time recovery** capability
- **Cross-region replication** для критических данных
- **Application state backups**

#### Failover Procedures
- **Health check** endpoints
- **Automatic failover** к standby servers
- **Circuit breaker** pattern для external APIs
- **Graceful degradation** при partial outages