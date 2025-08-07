# Database Schema Design
## CrazyGift - Telegram WebApp Casino

### Основные таблицы

#### 1. Users (Пользователи)
```sql
CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    telegram_id BIGINT UNIQUE NOT NULL,
    username VARCHAR(32),
    first_name VARCHAR(64),
    last_name VARCHAR(64),
    language_code VARCHAR(2) DEFAULT 'en',
    balance INTEGER DEFAULT 0, -- В звёздах
    referral_balance INTEGER DEFAULT 0,
    referral_code VARCHAR(8) UNIQUE,
    referred_by BIGINT REFERENCES users(telegram_id),
    cases_opened INTEGER DEFAULT 0,
    total_spent INTEGER DEFAULT 0,
    total_earned INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    is_banned BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_users_telegram_id ON users(telegram_id);
CREATE INDEX idx_users_referral_code ON users(referral_code);
CREATE INDEX idx_users_referred_by ON users(referred_by);
```

#### 2. Cases (Кейсы)
```sql
CREATE TABLE cases (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    price INTEGER NOT NULL, -- В звёздах
    image_url VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_cases_active ON cases(is_active);
CREATE INDEX idx_cases_price ON cases(price);
```

#### 3. Items (Предметы)
```sql
CREATE TABLE items (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    rarity VARCHAR(20) NOT NULL, -- common, rare, epic, legendary, mythic
    base_value INTEGER NOT NULL, -- Базовая стоимость в звёздах
    image_url VARCHAR(255),
    is_withdrawable BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_items_rarity ON items(rarity);
CREATE INDEX idx_items_value ON items(base_value);
```

#### 4. Case_Items (Содержимое кейсов)
```sql
CREATE TABLE case_items (
    id SERIAL PRIMARY KEY,
    case_id INTEGER REFERENCES cases(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE CASCADE,
    weight INTEGER NOT NULL DEFAULT 100, -- Вес для рулетки
    UNIQUE(case_id, item_id)
);

CREATE INDEX idx_case_items_case_id ON case_items(case_id);
CREATE INDEX idx_case_items_weight ON case_items(weight);
```

#### 5. User_Inventory (Инвентарь пользователей)
```sql
CREATE TABLE user_inventory (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(telegram_id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id),
    current_value INTEGER NOT NULL, -- Текущая стоимость (может быть апгрейднута)
    upgrade_level INTEGER DEFAULT 0,
    is_sold BOOLEAN DEFAULT false,
    is_withdrawn BOOLEAN DEFAULT false,
    acquired_from VARCHAR(50), -- 'case_opening', 'upgrade', 'referral'
    acquired_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_inventory_user_id ON user_inventory(user_id);
CREATE INDEX idx_inventory_item_id ON user_inventory(item_id);
CREATE INDEX idx_inventory_status ON user_inventory(is_sold, is_withdrawn);
```

#### 6. Transactions (Транзакции)
```sql
CREATE TABLE transactions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(telegram_id) ON DELETE CASCADE,
    transaction_type VARCHAR(20) NOT NULL, -- 'deposit', 'case_opening', 'sale', 'withdrawal', 'referral'
    amount INTEGER NOT NULL, -- В звёздах
    payment_method VARCHAR(20), -- 'telegram_stars', 'ton'
    external_id VARCHAR(100), -- ID от внешней платёжной системы
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'completed', 'failed', 'cancelled'
    metadata JSONB, -- Дополнительные данные
    created_at TIMESTAMP DEFAULT NOW(),
    completed_at TIMESTAMP
);

CREATE INDEX idx_transactions_user_id ON transactions(user_id);
CREATE INDEX idx_transactions_type ON transactions(transaction_type);
CREATE INDEX idx_transactions_status ON transactions(status);
CREATE INDEX idx_transactions_external_id ON transactions(external_id);
```

#### 7. Case_Openings (Открытия кейсов)
```sql
CREATE TABLE case_openings (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(telegram_id) ON DELETE CASCADE,
    case_id INTEGER REFERENCES cases(id),
    item_id INTEGER REFERENCES items(id),
    item_value INTEGER NOT NULL,
    transaction_id BIGINT REFERENCES transactions(id),
    opened_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_case_openings_user_id ON case_openings(user_id);
CREATE INDEX idx_case_openings_opened_at ON case_openings(opened_at);
```

#### 8. Upgrades (Апгрейды)
```sql
CREATE TABLE upgrades (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(telegram_id) ON DELETE CASCADE,
    from_inventory_id BIGINT REFERENCES user_inventory(id),
    target_item_id INTEGER REFERENCES items(id),
    success_chance DECIMAL(5,2) NOT NULL,
    is_successful BOOLEAN NOT NULL,
    cost INTEGER DEFAULT 0, -- Стоимость апгрейда
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_upgrades_user_id ON upgrades(user_id);
CREATE INDEX idx_upgrades_success ON upgrades(is_successful);
```

#### 9. Withdrawals (Заявки на вывод)
```sql
CREATE TABLE withdrawals (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(telegram_id) ON DELETE CASCADE,
    inventory_id BIGINT REFERENCES user_inventory(id),
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'approved', 'rejected', 'sent'
    admin_notes TEXT,
    contact_info JSONB, -- Контактная информация для отправки
    requested_at TIMESTAMP DEFAULT NOW(),
    processed_at TIMESTAMP,
    processed_by BIGINT -- ID админа
);

CREATE INDEX idx_withdrawals_user_id ON withdrawals(user_id);
CREATE INDEX idx_withdrawals_status ON withdrawals(status);
```

#### 10. Promo_Codes (Промокоды)
```sql
CREATE TABLE promo_codes (
    id SERIAL PRIMARY KEY,
    code VARCHAR(20) UNIQUE NOT NULL,
    reward_amount INTEGER NOT NULL,
    max_uses INTEGER DEFAULT 1,
    current_uses INTEGER DEFAULT 0,
    expires_at TIMESTAMP,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_promo_codes_code ON promo_codes(code);
CREATE INDEX idx_promo_codes_active ON promo_codes(is_active);
```

#### 11. Promo_Code_Uses (Использования промокодов)
```sql
CREATE TABLE promo_code_uses (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(telegram_id) ON DELETE CASCADE,
    promo_code_id INTEGER REFERENCES promo_codes(id),
    reward_amount INTEGER NOT NULL,
    used_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(user_id, promo_code_id)
);

CREATE INDEX idx_promo_uses_user_id ON promo_code_uses(user_id);
```

#### 12. Live_Feed (Лента активности)
```sql
CREATE TABLE live_feed (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(telegram_id),
    action_type VARCHAR(20) NOT NULL, -- 'case_opening', 'big_win', 'upgrade_success'
    item_name VARCHAR(100),
    item_value INTEGER,
    is_public BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_live_feed_created_at ON live_feed(created_at);
CREATE INDEX idx_live_feed_public ON live_feed(is_public);
```

#### 13. Settings (Настройки)
```sql
CREATE TABLE user_settings (
    user_id BIGINT PRIMARY KEY REFERENCES users(telegram_id) ON DELETE CASCADE,
    sound_enabled BOOLEAN DEFAULT true,
    vibration_enabled BOOLEAN DEFAULT false,
    language VARCHAR(2) DEFAULT 'en',
    notifications_enabled BOOLEAN DEFAULT true,
    updated_at TIMESTAMP DEFAULT NOW()
);
```

### Типы данных и ограничения

#### Перечисления (ENUM)
```sql
-- Редкость предметов
CREATE TYPE rarity_type AS ENUM ('common', 'rare', 'epic', 'legendary', 'mythic');

-- Типы транзакций
CREATE TYPE transaction_type AS ENUM ('deposit', 'case_opening', 'sale', 'withdrawal', 'referral', 'promo');

-- Статусы транзакций
CREATE TYPE transaction_status AS ENUM ('pending', 'completed', 'failed', 'cancelled');

-- Методы платежей
CREATE TYPE payment_method AS ENUM ('telegram_stars', 'ton');

-- Статусы заявок на вывод
CREATE TYPE withdrawal_status AS ENUM ('pending', 'approved', 'rejected', 'sent');
```

### Индексы для производительности

```sql
-- Составные индексы для частых запросов
CREATE INDEX idx_user_inventory_active ON user_inventory(user_id, is_sold, is_withdrawn);
CREATE INDEX idx_transactions_user_type ON transactions(user_id, transaction_type);
CREATE INDEX idx_case_openings_recent ON case_openings(opened_at DESC, user_id);
CREATE INDEX idx_live_feed_recent ON live_feed(created_at DESC) WHERE is_public = true;

-- Частичные индексы
CREATE INDEX idx_pending_withdrawals ON withdrawals(requested_at) WHERE status = 'pending';
CREATE INDEX idx_active_users ON users(created_at) WHERE is_active = true AND is_banned = false;
```

### Триггеры и автоматизация

```sql
-- Автоматическое обновление updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at 
    BEFORE UPDATE ON users 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Генерация реферального кода
CREATE OR REPLACE FUNCTION generate_referral_code()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.referral_code IS NULL THEN
        NEW.referral_code := 'CG' || UPPER(SUBSTRING(MD5(RANDOM()::TEXT), 1, 6));
    END IF;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER generate_user_referral_code 
    BEFORE INSERT ON users 
    FOR EACH ROW EXECUTE FUNCTION generate_referral_code();
```

### Представления (Views)

```sql
-- Статистика пользователей
CREATE VIEW user_stats AS
SELECT 
    u.telegram_id,
    u.username,
    u.balance,
    u.cases_opened,
    COUNT(ui.id) as items_count,
    SUM(CASE WHEN ui.is_sold = false AND ui.is_withdrawn = false THEN ui.current_value ELSE 0 END) as inventory_value,
    COUNT(DISTINCT r.telegram_id) as referrals_count,
    u.referral_balance
FROM users u
LEFT JOIN user_inventory ui ON u.telegram_id = ui.user_id
LEFT JOIN users r ON u.telegram_id = r.referred_by
GROUP BY u.telegram_id, u.username, u.balance, u.cases_opened, u.referral_balance;

-- Топ выигрыши
CREATE VIEW top_wins AS
SELECT 
    u.username,
    i.name as item_name,
    co.item_value,
    co.opened_at
FROM case_openings co
JOIN users u ON co.user_id = u.telegram_id
JOIN items i ON co.item_id = i.id
WHERE co.item_value >= 1000
ORDER BY co.item_value DESC, co.opened_at DESC;
```