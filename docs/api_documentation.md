# API Documentation Specification
## CrazyGift - Telegram WebApp Casino

### Базовая информация

**Base URL:** `https://api.crazygift.app/v1`  
**Authentication:** Telegram WebApp initData validation  
**Content-Type:** `application/json`  
**Rate Limiting:** 10 requests/second per user

### Аутентификация

Все запросы должны содержать заголовок с данными Telegram WebApp:
```
Authorization: tma <telegram_web_app_init_data>
```

---

## 1. Аутентификация и пользователи

### POST /auth/login
Авторизация пользователя через Telegram WebApp данные

**Request:**
```json
{
  "init_data": "telegram_web_app_init_data_string",
  "referral_code": "CG123456" // optional
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "telegram_id": 123456789,
      "username": "user123",
      "first_name": "John",
      "balance": 1451,
      "referral_code": "CG789ABC",
      "cases_opened": 15
    },
    "token": "jwt_token_here"
  }
}
```

### GET /users/profile
Получение профиля пользователя

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "telegram_id": 123456789,
      "username": "user123",
      "first_name": "John",
      "balance": 1451,
      "referral_balance": 156,
      "cases_opened": 15,
      "total_spent": 5000,
      "total_earned": 3200,
      "referral_code": "CG789ABC",
      "referrals_count": 3
    }
  }
}
```

### PUT /users/settings
Обновление настроек пользователя

**Request:**
```json
{
  "sound_enabled": true,
  "vibration_enabled": false,
  "language": "en",
  "notifications_enabled": true
}
```

---

## 2. Кейсы и предметы

### GET /cases
Получение списка доступных кейсов

**Response:**
```json
{
  "success": true,
  "data": {
    "cases": [
      {
        "id": 1,
        "name": "Telegram Case #1",
        "description": "Basic case with common items",
        "price": 150,
        "image_url": "/assets/cases/case1.png",
        "items_preview": [
          {
            "id": 1,
            "name": "Blue Bow Tie",
            "rarity": "common",
            "image_url": "/assets/items/bowtie.png",
            "weight": 40
          }
        ]
      }
    ]
  }
}
```

### GET /cases/:id/items
Получение содержимого конкретного кейса

**Response:**
```json
{
  "success": true,
  "data": {
    "case": {
      "id": 1,
      "name": "Telegram Case #1",
      "price": 150
    },
    "items": [
      {
        "id": 1,
        "name": "Blue Bow Tie",
        "rarity": "common",
        "base_value": 25,
        "image_url": "/assets/items/bowtie.png",
        "weight": 40
      },
      {
        "id": 2,
        "name": "Golden Star",
        "rarity": "legendary",
        "base_value": 500,
        "image_url": "/assets/items/star.png",
        "weight": 5
      }
    ]
  }
}
```

### POST /cases/:id/open
Открытие кейса

**Request:**
```json
{
  "payment_method": "balance" // or "telegram_stars", "ton"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "opening": {
      "id": 12345,
      "case_id": 1,
      "won_item": {
        "id": 1,
        "name": "Blue Bow Tie",
        "rarity": "common",
        "value": 25,
        "image_url": "/assets/items/bowtie.png"
      },
      "roulette_sequence": [
        {"item_id": 2, "position": 0},
        {"item_id": 1, "position": 1},
        {"item_id": 3, "position": 2}
      ],
      "winning_position": 1
    },
    "new_balance": 1426
  }
}
```

---

## 3. Инвентарь

### GET /inventory
Получение инвентаря пользователя

**Query params:**
- `filter`: all, sellable, rare, common, mythic, legendary
- `page`: номер страницы (default: 1)
- `limit`: количество на страницу (default: 20)

**Response:**
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": 123,
        "item": {
          "id": 1,
          "name": "Blue Bow Tie",
          "rarity": "common",
          "image_url": "/assets/items/bowtie.png"
        },
        "current_value": 25,
        "upgrade_level": 0,
        "acquired_at": "2025-01-15T10:30:00Z"
      }
    ],
    "total_count": 45,
    "total_value": 1250
  }
}
```

### POST /inventory/:id/sell
Продажа предмета из инвентаря

**Response:**
```json
{
  "success": true,
  "data": {
    "sold_for": 25,
    "new_balance": 1476,
    "transaction_id": 67890
  }
}
```

### POST /inventory/:id/withdraw
Заявка на вывод предмета

**Request:**
```json
{
  "contact_info": {
    "delivery_method": "telegram",
    "contact": "@username",
    "notes": "Please send during business hours"
  }
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "withdrawal_id": 123,
    "status": "pending",
    "estimated_processing": "24-48 hours"
  }
}
```

---

## 4. Апгрейды

### GET /upgrades/targets/:item_id
Получение доступных целей для апгрейда

**Response:**
```json
{
  "success": true,
  "data": {
    "source_item": {
      "id": 123,
      "name": "Blue Bow Tie",
      "current_value": 25
    },
    "targets": [
      {
        "item_id": 5,
        "name": "Golden Ring",
        "rarity": "epic",
        "target_value": 100,
        "success_chance": 25.5,
        "cost": 10
      }
    ]
  }
}
```

### POST /upgrades/attempt
Попытка апгрейда предмета

**Request:**
```json
{
  "inventory_id": 123,
  "target_item_id": 5
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "upgrade": {
      "id": 456,
      "is_successful": true,
      "chance_was": 25.5,
      "result_item": {
        "id": 789,
        "name": "Golden Ring",
        "rarity": "epic",
        "value": 100
      }
    },
    "new_balance": 1466
  }
}
```

---

## 5. Платежи

### POST /payments/deposit
Создание платежа для пополнения

**Request:**
```json
{
  "amount": 100,
  "payment_method": "telegram_stars" // or "ton"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "payment": {
      "id": "pay_123456",
      "amount": 100,
      "method": "telegram_stars",
      "status": "pending",
      "payment_url": "https://t.me/invoice/ABC123",
      "expires_at": "2025-01-15T11:00:00Z"
    }
  }
}
```

### POST /payments/webhook/telegram
Webhook для обработки платежей Telegram Stars

### POST /payments/webhook/ton
Webhook для обработки TON платежей

### GET /payments/history
История платежей пользователя

**Response:**
```json
{
  "success": true,
  "data": {
    "transactions": [
      {
        "id": 123,
        "type": "deposit",
        "amount": 100,
        "method": "telegram_stars",
        "status": "completed",
        "created_at": "2025-01-15T10:30:00Z"
      }
    ]
  }
}
```

---

## 6. Реферальная система

### GET /referrals/stats
Статистика реферальной программы

**Response:**
```json
{
  "success": true,
  "data": {
    "referral_code": "CG789ABC",
    "referral_link": "https://t.me/crazygift_bot?start=CG789ABC",
    "stats": {
      "total_referrals": 15,
      "active_referrals": 8,
      "total_earned": 1250,
      "current_balance": 156
    },
    "recent_referrals": [
      {
        "username": "user456",
        "joined_at": "2025-01-14T15:20:00Z",
        "total_deposited": 500
      }
    ]
  }
}
```

### POST /referrals/withdraw
Вывод реферального баланса на основной

**Response:**
```json
{
  "success": true,
  "data": {
    "withdrawn_amount": 156,
    "new_main_balance": 1607,
    "new_referral_balance": 0
  }
}
```

---

## 7. Промокоды

### POST /promo/activate
Активация промокода

**Request:**
```json
{
  "code": "WELCOME100"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "reward": 100,
    "new_balance": 1551,
    "message": "Промокод успешно активирован!"
  }
}
```

---

## 8. Live Feed и статистика

### GET /feed/live
Получение ленты последних действий

**Response:**
```json
{
  "success": true,
  "data": {
    "feed": [
      {
        "id": 123,
        "user": "user***",
        "action": "won",
        "item_name": "Golden Star",
        "item_value": 500,
        "timestamp": "2025-01-15T10:45:00Z"
      },
      {
        "id": 124,
        "user": "player***",
        "action": "upgraded",
        "item_name": "Diamond Crown",
        "item_value": 1200,
        "timestamp": "2025-01-15T10:42:00Z"
      }
    ],
    "online_count": 342
  }
}
```

### GET /stats/global
Глобальная статистика игры

**Response:**
```json
{
  "success": true,
  "data": {
    "total_cases_opened": 15487,
    "total_users": 2341,
    "online_now": 342,
    "total_prizes_won": 12456,
    "biggest_win_today": {
      "item_name": "Mystic Crown",
      "value": 2500,
      "winner": "lucky***"
    }
  }
}
```

---

## 9. WebSocket Events

### Connection
```
wss://api.crazygift.app/ws?token=jwt_token
```

### Events от сервера:

#### balance_updated
```json
{
  "event": "balance_updated",
  "data": {
    "new_balance": 1500,
    "change": 100,
    "reason": "case_opening"
  }
}
```

#### live_feed_update
```json
{
  "event": "live_feed_update",
  "data": {
    "user": "player***",
    "action": "won",
    "item_name": "Golden Star",
    "item_value": 500
  }
}
```

#### inventory_updated
```json
{
  "event": "inventory_updated",
  "data": {
    "action": "added", // "added", "removed", "upgraded"
    "item": {
      "id": 789,
      "name": "Blue Bow Tie",
      "value": 25
    }
  }
}
```

---

## 10. Коды ошибок

### Стандартные HTTP коды:
- `200` - Успех
- `400` - Неверный запрос
- `401` - Не авторизован
- `403` - Доступ запрещён
- `404` - Не найдено
- `429` - Превышен лимит запросов
- `500` - Внутренняя ошибка сервера

### Кастомные коды ошибок:

```json
{
  "success": false,
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Недостаточно средств для открытия кейса",
    "details": {
      "required": 150,
      "current": 100
    }
  }
}
```

#### Список кодов ошибок:
- `INVALID_TELEGRAM_DATA` - Неверные данные Telegram
- `USER_BANNED` - Пользователь заблокирован
- `INSUFFICIENT_BALANCE` - Недостаточно средств
- `CASE_NOT_FOUND` - Кейс не найден
- `ITEM_NOT_IN_INVENTORY` - Предмет не в инвентаре
- `ITEM_ALREADY_SOLD` - Предмет уже продан
- `PROMO_CODE_INVALID` - Промокод недействителен
- `PROMO_CODE_USED` - Промокод уже использован
- `PAYMENT_FAILED` - Ошибка платежа
- `UPGRADE_FAILED` - Ошибка апгрейда
- `RATE_LIMIT_EXCEEDED` - Превышен лимит запросов

---

## 11. Middleware и безопасность

### Rate Limiting
```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 7
X-RateLimit-Reset: 1642507200
```

### Валидация Telegram данных
Все запросы проверяются на подлинность через crypto.hmac с secret token бота.

### CORS заголовки
```
Access-Control-Allow-Origin: https://t.me
Access-Control-Allow-Methods: GET, POST, PUT, DELETE
Access-Control-Allow-Headers: Authorization, Content-Type
```

---

## 12. Версионирование API

### Текущая версия: v1
- Базовая функциональность
- Telegram WebApp интеграция
- Базовые платежи

### Планируемая версия: v2
- Расширенная аналитика
- Дополнительные игровые механики
- Улучшенная система апгрейдов

### Обратная совместимость
- Поддержка старых версий в течение 6 месяцев
- Уведомления о deprecation за 3 месяца
- Миграционные guide для обновления

---

## 13. Тестирование API

### Test Environment
**Base URL:** `https://api-test.crazygift.app/v1`

### Тестовые данные
```json
{
  "test_user": {
    "telegram_id": 999999999,
    "username": "testuser",
    "balance": 10000
  },
  "test_promo_codes": ["TEST100", "DEBUG50"],
  "test_payment_tokens": {
    "success": "test_success_token",
    "fail": "test_fail_token"
  }
}
```

### Постман коллекция
Доступна коллекция Postman с примерами всех endpoint'ов и тестовыми данными.
        