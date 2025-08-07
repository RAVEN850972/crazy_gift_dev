# Security Guidelines for Telegram WebApp
## CrazyGift - Security Best Practices

### 1. Telegram WebApp Authentication

#### initData Validation
```python
import hashlib
import hmac
from urllib.parse import unquote, parse_qsl

def validate_telegram_data(init_data: str, bot_token: str) -> bool:
    """
    Валидация данных от Telegram WebApp
    """
    try:
        # Парсим данные
        parsed_data = dict(parse_qsl(unquote(init_data)))
        
        # Извлекаем hash и удаляем его из данных
        received_hash = parsed_data.pop('hash', None)
        if not received_hash:
            return False
        
        # Сортируем ключи и создаем строку для проверки
        data_check_string = '\n'.join([
            f"{key}={value}" 
            for key, value in sorted(parsed_data.items())
        ])
        
        # Создаем secret key
        secret_key = hmac.new(
            "WebAppData".encode(), 
            bot_token.encode(), 
            hashlib.sha256
        ).digest()
        
        # Вычисляем HMAC
        calculated_hash = hmac.new(
            secret_key,
            data_check_string.encode(),
            hashlib.sha256
        ).hexdigest()
        
        return calculated_hash == received_hash
        
    except Exception:
        return False
```

#### Data Expiration Check
```python
import time
from datetime import datetime

def check_data_freshness(auth_date: int, max_age_seconds: int = 86400) -> bool:
    """
    Проверка свежести данных (не старше 24 часов)
    """
    current_time = int(time.time())
    return (current_time - auth_date) <= max_age_seconds
```

### 2. API Security Implementation

#### JWT Token Management
```python
import jwt
from datetime import datetime, timedelta
from typing import Optional

class JWTManager:
    def __init__(self, secret_key: str, algorithm: str = "HS256"):
        self.secret_key = secret_key
        self.algorithm = algorithm
        self.access_token_expire = timedelta(hours=1)
        self.refresh_token_expire = timedelta(days=7)
    
    def create_access_token(self, user_id: int) -> str:
        expire = datetime.utcnow() + self.access_token_expire
        payload = {
            "user_id": user_id,
            "type": "access",
            "exp": expire,
            "iat": datetime.utcnow()
        }
        return jwt.encode(payload, self.secret_key, algorithm=self.algorithm)
    
    def create_refresh_token(self, user_id: int) -> str:
        expire = datetime.utcnow() + self.refresh_token_expire
        payload = {
            "user_id": user_id,
            "type": "refresh",
            "exp": expire,
            "iat": datetime.utcnow()
        }
        return jwt.encode(payload, self.secret_key, algorithm=self.algorithm)
    
    def verify_token(self, token: str) -> Optional[dict]:
        try:
            payload = jwt.decode(
                token, 
                self.secret_key, 
                algorithms=[self.algorithm]
            )
            return payload
        except jwt.ExpiredSignatureError:
            return None
        except jwt.InvalidTokenError:
            return None
```

#### Rate Limiting Implementation
```python
import redis
from datetime import datetime, timedelta
from fastapi import HTTPException

class RateLimiter:
    def __init__(self, redis_client: redis.Redis):
        self.redis = redis_client
    
    def check_rate_limit(
        self, 
        user_id: int, 
        action: str,
        limit: int = 10,
        window_seconds: int = 60
    ) -> bool:
        """
        Проверка лимита запросов
        """
        key = f"rate_limit:{user_id}:{action}"
        current_time = int(datetime.utcnow().timestamp())
        
        # Sliding window log
        pipe = self.redis.pipeline()
        pipe.zremrangebyscore(key, 0, current_time - window_seconds)
        pipe.zadd(key, {str(current_time): current_time})
        pipe.zcount(key, current_time - window_seconds, current_time)
        pipe.expire(key, window_seconds)
        
        results = pipe.execute()
        request_count = results[2]
        
        if request_count > limit:
            raise HTTPException(
                status_code=429,
                detail=f"Rate limit exceeded: {limit} requests per {window_seconds} seconds"
            )
        
        return True
```

### 3. Input Validation & Sanitization

#### Data Validation Schema
```python
from pydantic import BaseModel, Field, validator
from typing import Optional

class CaseOpenRequest(BaseModel):
    case_id: int = Field(..., gt=0, description="Case ID must be positive")
    payment_method: str = Field(..., regex="^(balance|telegram_stars|ton)$")
    
    @validator('case_id')
    def validate_case_id(cls, v):
        if v > 1000:  # Max case ID
            raise ValueError('Invalid case ID')
        return v

class UpgradeRequest(BaseModel):
    inventory_id: int = Field(..., gt=0)
    target_item_id: int = Field(..., gt=0)
    
    class Config:
        # Запрещаем дополнительные поля
        extra = "forbid"
```

#### SQL Injection Prevention
```python
from sqlalchemy import text
from sqlalchemy.orm import Session

# ❌ НЕПРАВИЛЬНО - уязвимо к SQL injection
def get_user_bad(db: Session, user_id: str):
    query = f"SELECT * FROM users WHERE telegram_id = {user_id}"
    return db.execute(text(query)).fetchone()

# ✅ ПРАВИЛЬНО - параметризованные запросы
def get_user_safe(db: Session, user_id: int):
    query = text("SELECT * FROM users WHERE telegram_id = :user_id")
    return db.execute(query, {"user_id": user_id}).fetchone()

# ✅ ЕЩЁ ЛУЧШЕ - использование ORM
def get_user_orm(db: Session, user_id: int):
    return db.query(User).filter(User.telegram_id == user_id).first()
```

### 4. Payment Security

#### Webhook Signature Validation
```python
import hashlib
import hmac

def validate_telegram_stars_webhook(
    body: bytes, 
    signature: str, 
    bot_token: str
) -> bool:
    """
    Валидация webhook от Telegram Stars
    """
    secret_key = hashlib.sha256(bot_token.encode()).digest()
    expected_signature = hmac.new(
        secret_key,
        body,
        hashlib.sha256
    ).hexdigest()
    
    return hmac.compare_digest(signature, expected_signature)

def validate_ton_webhook(
    body: bytes,
    signature: str,
    webhook_secret: str
) -> bool:
    """
    Валидация webhook от TON
    """
    expected_signature = hmac.new(
        webhook_secret.encode(),
        body,
        hashlib.sha256
    ).hexdigest()
    
    return hmac.compare_digest(signature, expected_signature)
```

#### Transaction Idempotency
```python
from sqlalchemy.exc import IntegrityError

class PaymentProcessor:
    def process_payment(
        self, 
        external_payment_id: str,
        user_id: int,
        amount: int
    ) -> bool:
        """
        Идемпотентная обработка платежа
        """
        try:
            # Проверяем, не обработан ли уже платёж
            existing = db.query(Transaction).filter(
                Transaction.external_id == external_payment_id
            ).first()
            
            if existing:
                if existing.status == 'completed':
                    return True  # Уже обработан
                elif existing.status == 'failed':
                    return False  # Уже провален
                else:
                    # Повторная попытка
                    return self._complete_payment(existing)
            
            # Создаём новую транзакцию
            transaction = Transaction(
                external_id=external_payment_id,
                user_id=user_id,
                amount=amount,
                status='pending'
            )
            
            db.add(transaction)
            db.commit()
            
            return self._complete_payment(transaction)
            
        except IntegrityError:
            # Concurrent access - платёж уже обрабатывается
            db.rollback()
            return self.process_payment(external_payment_id, user_id, amount)
```

### 5. Data Protection

#### Sensitive Data Encryption
```python
from cryptography.fernet import Fernet
import base64
import os

class DataEncryption:
    def __init__(self):
        key = os.environ.get('ENCRYPTION_KEY')
        if not key:
            # Generate new key for development
            key = Fernet.generate_key()
        
        if isinstance(key, str):
            key = key.encode()
            
        self.cipher = Fernet(key)
    
    def encrypt(self, data: str) -> str:
        """Шифрование данных"""
        return self.cipher.encrypt(data.encode()).decode()
    
    def decrypt(self, encrypted_data: str) -> str:
        """Расшифровка данных"""
        return self.cipher.decrypt(encrypted_data.encode()).decode()

# Использование для хранения контактных данных
encryptor = DataEncryption()

class Withdrawal(BaseModel):
    contact_info: str  # Зашифрованные контактные данные
    
    def set_contact_info(self, contact_data: dict):
        self.contact_info = encryptor.encrypt(json.dumps(contact_data))
    
    def get_contact_info(self) -> dict:
        return json.loads(encryptor.decrypt(self.contact_info))
```

#### PII Data Anonymization
```python
import hashlib

def anonymize_username(username: str) -> str:
    """
    Анонимизация username для публичного показа
    """
    if not username or len(username) < 3:
        return "user***"
    
    return username[:3] + "***"

def hash_sensitive_data(data: str) -> str:
    """
    Хеширование чувствительных данных для логов
    """
    return hashlib.sha256(data.encode()).hexdigest()[:8]
```

### 6. Session Security

#### Secure Session Management
```python
import redis
import json
from datetime import datetime, timedelta

class SessionManager:
    def __init__(self, redis_client: redis.Redis):
        self.redis = redis_client
        self.session_ttl = 86400  # 24 hours
    
    def create_session(self, user_id: int, telegram_data: dict) -> str:
        session_id = secrets.token_urlsafe(32)
        session_data = {
            "user_id": user_id,
            "created_at": datetime.utcnow().isoformat(),
            "telegram_data": telegram_data,
            "last_activity": datetime.utcnow().isoformat()
        }
        
        self.redis.setex(
            f"session:{session_id}",
            self.session_ttl,
            json.dumps(session_data)
        )
        
        return session_id
    
    def validate_session(self, session_id: str) -> dict:
        session_data = self.redis.get(f"session:{session_id}")
        if not session_data:
            return None
        
        data = json.loads(session_data)
        
        # Update last activity
        data["last_activity"] = datetime.utcnow().isoformat()
        self.redis.setex(
            f"session:{session_id}",
            self.session_ttl,
            json.dumps(data)
        )
        
        return data
    
    def invalidate_session(self, session_id: str):
        self.redis.delete(f"session:{session_id}")
```

### 7. Business Logic Security

#### Balance Validation
```python
class BalanceManager:
    def __init__(self, db: Session):
        self.db = db
    
    def deduct_balance(self, user_id: int, amount: int) -> bool:
        """
        Безопасное списание баланса с проверками
        """
        with self.db.begin():
            # Блокируем запись пользователя для обновления
            user = self.db.query(User).filter(
                User.telegram_id == user_id
            ).with_for_update().first()
            
            if not user:
                raise ValueError("User not found")
            
            if user.balance < amount:
                raise ValueError("Insufficient balance")
            
            if amount <= 0:
                raise ValueError("Invalid amount")
            
            # Atomic update
            user.balance -= amount
            self.db.commit()
            
            # Log transaction
            self._log_balance_change(user_id, -amount, "case_opening")
            
            return True
    
    def _log_balance_change(self, user_id: int, amount: int, reason: str):
        transaction = BalanceTransaction(
            user_id=user_id,
            amount=amount,
            reason=reason,
            timestamp=datetime.utcnow()
        )
        self.db.add(transaction)
        self.db.commit()
```

#### Game Logic Validation
```python
class CaseOpeningValidator:
    def validate_case_opening(
        self, 
        user_id: int, 
        case_id: int,
        payment_method: str
    ) -> bool:
        """
        Валидация открытия кейса
        """
        # Проверка существования кейса
        case = self.db.query(Case).filter(Case.id == case_id).first()
        if not case or not case.is_active:
            raise ValueError("Case not found or inactive")
        
        # Проверка пользователя
        user = self.db.query(User).filter(User.telegram_id == user_id).first()
        if not user or user.is_banned:
            raise ValueError("User not found or banned")
        
        # Проверка баланса
        if payment_method == "balance" and user.balance < case.price:
            raise ValueError("Insufficient balance")
        
        # Rate limiting для открытия кейсов
        recent_openings = self.db.query(CaseOpening).filter(
            CaseOpening.user_id == user_id,
            CaseOpening.opened_at > datetime.utcnow() - timedelta(minutes=1)
        ).count()
        
        if recent_openings > 10:  # Максимум 10 кейсов в минуту
            raise ValueError("Rate limit exceeded")
        
        return True

class UpgradeValidator:
    def validate_upgrade_attempt(
        self,
        user_id: int,
        inventory_id: int,
        target_item_id: int
    ) -> bool:
        """
        Валидация попытки апгрейда
        """
        # Проверка владения предметом
        inventory_item = self.db.query(UserInventory).filter(
            UserInventory.id == inventory_id,
            UserInventory.user_id == user_id,
            UserInventory.is_sold == False,
            UserInventory.is_withdrawn == False
        ).first()
        
        if not inventory_item:
            raise ValueError("Item not found in user inventory")
        
        # Проверка целевого предмета
        target_item = self.db.query(Item).filter(Item.id == target_item_id).first()
        if not target_item:
            raise ValueError("Target item not found")
        
        # Проверка логики апгрейда (цель должна быть дороже)
        if target_item.base_value <= inventory_item.current_value:
            raise ValueError("Invalid upgrade target")
        
        # Проверка лимита апгрейдов в день
        today_upgrades = self.db.query(Upgrade).filter(
            Upgrade.user_id == user_id,
            Upgrade.created_at > datetime.utcnow().date()
        ).count()
        
        if today_upgrades >= 50:  # Максимум 50 апгрейдов в день
            raise ValueError("Daily upgrade limit exceeded")
        
        return True
```

### 8. Error Handling & Information Disclosure

#### Secure Error Responses
```python
from fastapi import HTTPException
import logging

class SecurityError(Exception):
    """Базовый класс для security ошибок"""
    pass

class AuthenticationError(SecurityError):
    """Ошибки аутентификации"""
    pass

class AuthorizationError(SecurityError):
    """Ошибки авторизации"""
    pass

def secure_error_handler(error: Exception) -> dict:
    """
    Безопасная обработка ошибок без раскрытия внутренней информации
    """
    # Логируем полную ошибку для дебага
    logging.error(f"Error occurred: {str(error)}", exc_info=True)
    
    if isinstance(error, AuthenticationError):
        return {
            "success": False,
            "error": {
                "code": "AUTHENTICATION_FAILED",
                "message": "Authentication required"
            }
        }
    elif isinstance(error, AuthorizationError):
        return {
            "success": False,
            "error": {
                "code": "ACCESS_DENIED",
                "message": "Access denied"
            }
        }
    elif isinstance(error, ValueError):
        return {
            "success": False,
            "error": {
                "code": "INVALID_REQUEST",
                "message": "Invalid request parameters"
            }
        }
    else:
        # Не раскрываем внутренние ошибки
        return {
            "success": False,
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "An error occurred while processing your request"
            }
        }
```

### 9. Logging & Monitoring Security

#### Secure Logging
```python
import logging
import json
from datetime import datetime
from typing import Any, Dict

class SecurityLogger:
    def __init__(self):
        self.logger = logging.getLogger("security")
        
    def log_security_event(
        self,
        event_type: str,
        user_id: int = None,
        details: Dict[str, Any] = None,
        severity: str = "INFO"
    ):
        """
        Логирование security событий
        """
        log_entry = {
            "timestamp": datetime.utcnow().isoformat(),
            "event_type": event_type,
            "user_id": self._hash_user_id(user_id) if user_id else None,
            "severity": severity,
            "details": self._sanitize_details(details or {})
        }
        
        if severity == "CRITICAL":
            self.logger.critical(json.dumps(log_entry))
        elif severity == "WARNING":
            self.logger.warning(json.dumps(log_entry))
        else:
            self.logger.info(json.dumps(log_entry))
    
    def _hash_user_id(self, user_id: int) -> str:
        """Хеширование user_id для логов"""
        return hashlib.sha256(str(user_id).encode()).hexdigest()[:8]
    
    def _sanitize_details(self, details: Dict[str, Any]) -> Dict[str, Any]:
        """Удаление чувствительной информации из логов"""
        sensitive_keys = ['password', 'token', 'private_key', 'secret']
        sanitized = {}
        
        for key, value in details.items():
            if any(sensitive in key.lower() for sensitive in sensitive_keys):
                sanitized[key] = "[REDACTED]"
            else:
                sanitized[key] = value
        
        return sanitized

# Использование
security_logger = SecurityLogger()

def log_failed_login(user_id: int, reason: str):
    security_logger.log_security_event(
        event_type="LOGIN_FAILED",
        user_id=user_id,
        details={"reason": reason, "ip": "xxx.xxx.xxx.xxx"},
        severity="WARNING"
    )

def log_suspicious_activity(user_id: int, activity: str):
    security_logger.log_security_event(
        event_type="SUSPICIOUS_ACTIVITY",
        user_id=user_id,
        details={"activity": activity},
        severity="CRITICAL"
    )
```

### 10. Frontend Security

#### Content Security Policy (CSP)
```python
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.middleware.cors import CORSMiddleware

def setup_security_middleware(app):
    """
    Настройка security middleware
    """
    # CSP заголовки
    @app.middleware("http")
    async def add_security_headers(request, call_next):
        response = await call_next(request)
        
        # Content Security Policy
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "script-src 'self' https://telegram.org; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: https:; "
            "connect-src 'self' wss: https:; "
            "frame-ancestors https://web.telegram.org;"
        )
        
        # Другие security заголовки
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        
        return response
    
    # CORS для Telegram WebApp
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["https://web.telegram.org"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["*"],
    )
    
    # Trusted hosts
    app.add_middleware(
        TrustedHostMiddleware, 
        allowed_hosts=["api.crazygift.app", "*.crazygift.app"]
    )
```

#### XSS Prevention
```javascript
// Frontend: Безопасная работа с пользовательским вводом
class SecurityUtils {
    static escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    static sanitizeInput(input) {
        // Удаляем потенциально опасные символы
        return input.replace(/[<>\"'&]/g, '');
    }
    
    static validateNumber(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
        const num = parseInt(value);
        if (isNaN(num) || num < min || num > max) {
            throw new Error('Invalid number');
        }
        return num;
    }
}

// Использование
function updateBalance(newBalance) {
    const balanceElement = document.getElementById('balance');
    // Безопасное обновление текста
    balanceElement.textContent = SecurityUtils.escapeHtml(newBalance.toString());
}
```

### 11. Environment Security

#### Environment Variables Management
```python
import os
from typing import Optional

class SecurityConfig:
    # Обязательные переменные
    TELEGRAM_BOT_TOKEN: str = os.getenv("TELEGRAM_BOT_TOKEN")
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY")
    DATABASE_URL: str = os.getenv("DATABASE_URL")
    REDIS_URL: str = os.getenv("REDIS_URL")
    
    # Опциональные с fallback
    RATE_LIMIT_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))
    SESSION_TIMEOUT: int = int(os.getenv("SESSION_TIMEOUT", "86400"))
    
    # Валидация критических настроек
    def __post_init__(self):
        required_vars = [
            "TELEGRAM_BOT_TOKEN",
            "JWT_SECRET_KEY", 
            "DATABASE_URL",
            "REDIS_URL"
        ]
        
        missing_vars = []
        for var in required_vars:
            if not getattr(self, var):
                missing_vars.append(var)
        
        if missing_vars:
            raise ValueError(f"Missing required environment variables: {missing_vars}")
        
        # Проверка сложности JWT секрета
        if len(self.JWT_SECRET_KEY) < 32:
            raise ValueError("JWT_SECRET_KEY must be at least 32 characters long")

# Docker secrets management
def load_secret(secret_name: str) -> Optional[str]:
    """
    Загрузка секретов из Docker secrets или файловой системы
    """
    secret_path = f"/run/secrets/{secret_name}"
    
    if os.path.exists(secret_path):
        with open(secret_path, 'r') as f:
            return f.read().strip()
    
    # Fallback to environment variable
    return os.getenv(secret_name.upper())
```

### 12. Security Checklist

#### Pre-Production Security Audit
```markdown
## Security Checklist ✅

### Authentication & Authorization
- [ ] Telegram WebApp initData validation implemented
- [ ] JWT tokens with proper expiration
- [ ] Session management with Redis
- [ ] Rate limiting on all endpoints
- [ ] User role-based access control

### Input Validation
- [ ] Pydantic models for all API inputs
- [ ] SQL injection prevention (parameterized queries)
- [ ] XSS prevention in frontend
- [ ] File upload validation (if applicable)
- [ ] Input length limits

### Data Protection
- [ ] Sensitive data encryption at rest
- [ ] TLS 1.3 for all connections
- [ ] Database connection encryption
- [ ] PII data anonymization in logs
- [ ] Secure password storage (if applicable)

### API Security
- [ ] CORS properly configured
- [ ] Security headers implemented
- [ ] Error messages don't leak sensitive info
- [ ] API versioning strategy
- [ ] Webhook signature validation

### Infrastructure Security
- [ ] Environment variables for secrets
- [ ] Docker security best practices
- [ ] Network segmentation
- [ ] Firewall rules configured
- [ ] Regular security updates

### Monitoring & Logging
- [ ] Security event logging
- [ ] Failed authentication monitoring
- [ ] Anomaly detection
- [ ] Log rotation and retention
- [ ] SIEM integration (if applicable)

### Business Logic Security
- [ ] Balance manipulation prevention
- [ ] Game logic validation
- [ ] Transaction idempotency
- [ ] Anti-fraud measures
- [ ] Abuse prevention mechanisms
```

### 13. Incident Response Plan

#### Security Incident Response
```python
class SecurityIncidentResponse:
    def __init__(self):
        self.severity_levels = {
            "LOW": {"response_time": 24, "escalation": False},
            "MEDIUM": {"response_time": 4, "escalation": True},
            "HIGH": {"response_time": 1, "escalation": True},
            "CRITICAL": {"response_time": 0.25, "escalation": True}
        }
    
    def handle_suspicious_activity(self, user_id: int, activity_type: str):
        """
        Обработка подозрительной активности
        """
        severity = self._assess_severity(activity_type)
        
        if severity in ["HIGH", "CRITICAL"]:
            # Немедленные действия
            self._suspend_user_temporarily(user_id)
            self._alert_administrators(user_id, activity_type, severity)
            
        # Логирование
        security_logger.log_security_event(
            event_type="SUSPICIOUS_ACTIVITY_DETECTED",
            user_id=user_id,
            details={"activity": activity_type, "severity": severity},
            severity=severity
        )
    
    def _assess_severity(self, activity_type: str) -> str:
        """
        Оценка серьёзности инцидента
        """
        critical_activities = ["payment_fraud", "account_takeover", "data_breach"]
        high_activities = ["rate_limit_abuse", "balance_manipulation"]
        medium_activities = ["suspicious_login", "unusual_behavior"]
        
        if activity_type in critical_activities:
            return "CRITICAL"
        elif activity_type in high_activities:
            return "HIGH"
        elif activity_type in medium_activities:
            return "MEDIUM"
        else:
            return "LOW"
    
    def _suspend_user_temporarily(self, user_id: int, duration_hours: int = 24):
        """
        Временная приостановка аккаунта
        """
        # Реализация временной блокировки
        pass
    
    def _alert_administrators(self, user_id: int, activity: str, severity: str):
        """
        Уведомление администраторов
        """
        # Отправка уведомлений в Telegram/Email/Slack
        pass
```

Эти guidelines обеспечивают комплексную безопасность Telegram WebApp, покрывая все критические аспекты от аутентификации до мониторинга инцидентов.