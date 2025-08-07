// js/core/componentLoader.js - Система загрузки HTML компонентов
class ComponentLoader {
    constructor() {
        this.cache = new Map();
        this.instances = new Map();
        this.loadingPromises = new Map();
    }

    // Загрузка HTML шаблона компонента
    async loadTemplate(componentName) {
        // Проверяем кеш
        if (this.cache.has(componentName)) {
            return this.cache.get(componentName);
        }

        // Проверяем, не загружается ли уже
        if (this.loadingPromises.has(componentName)) {
            return this.loadingPromises.get(componentName);
        }

        // Создаем промис загрузки
        const loadingPromise = this.fetchTemplate(componentName);
        this.loadingPromises.set(componentName, loadingPromise);

        try {
            const template = await loadingPromise;
            this.cache.set(componentName, template);
            this.loadingPromises.delete(componentName);
            return template;
        } catch (error) {
            this.loadingPromises.delete(componentName);
            throw error;
        }
    }

    async fetchTemplate(componentName) {
        try {
            const response = await fetch(`/components/${componentName}.html`);
            
            if (!response.ok) {
                throw new Error(`Failed to load component "${componentName}": ${response.status}`);
            }

            const html = await response.text();
            
            // Создаем template элемент
            const template = document.createElement('template');
            template.innerHTML = html.trim();
            
            return template;
        } catch (error) {
            console.error(`ComponentLoader: ошибка загрузки компонента "${componentName}":`, error);
            throw error;
        }
    }

    // Создание экземпляра компонента
    async create(componentName, data = {}, options = {}) {
        const template = await this.loadTemplate(componentName);
        const clone = template.content.cloneNode(true);
        
        // Получаем корневой элемент
        const element = clone.firstElementChild;
        if (!element) {
            throw new Error(`Component "${componentName}" должен содержать корневой элемент`);
        }

        // Устанавливаем атрибуты
        element.setAttribute('data-component', componentName);
        if (options.id) {
            element.id = options.id;
        }

        // Заполняем данными
        this.populateData(element, data);

        // Инициализируем компонент
        await this.initializeComponent(element, componentName, data, options);

        return element;
    }

    // Рендер компонента в контейнер
    async render(componentName, container, data = {}, options = {}) {
        if (typeof container === 'string') {
            container = document.querySelector(container);
        }

        if (!container) {
            throw new Error(`Container not found for component "${componentName}"`);
        }

        const element = await this.create(componentName, data, options);
        
        if (options.replace) {
            container.innerHTML = '';
        }
        
        container.appendChild(element);
        
        // Триггерим событие
        EventBus.emit('component:rendered', { 
            componentName, 
            element, 
            container, 
            data 
        });

        return element;
    }

    // Заполнение данными
    populateData(element, data) {
        // Заполняем текстовые элементы
        Object.keys(data).forEach(key => {
            const selector = `[data-text="${key}"]`;
            const textElements = element.querySelectorAll(selector);
            
            textElements.forEach(el => {
                el.textContent = data[key];
            });
        });

        // Заполняем атрибуты
        Object.keys(data).forEach(key => {
            const selector = `[data-attr-${key}]`;
            const attrElements = element.querySelectorAll(selector);
            
            attrElements.forEach(el => {
                const attrName = el.getAttribute(`data-attr-${key}`);
                if (attrName) {
                    el.setAttribute(attrName, data[key]);
                }
            });
        });

        // Заполняем src для изображений
        Object.keys(data).forEach(key => {
            if (key.endsWith('_src') || key.endsWith('_url') || key === 'image') {
                const imgSelector = `[data-img="${key}"]`;
                const images = element.querySelectorAll(imgSelector);
                
                images.forEach(img => {
                    img.src = data[key];
                    img.alt = data[key.replace(/_src|_url/, '_alt')] || '';
                });
            }
        });

        // Условное отображение
        Object.keys(data).forEach(key => {
            if (key.startsWith('show_')) {
                const condition = data[key];
                const targetKey = key.replace('show_', '');
                const conditionalElements = element.querySelectorAll(`[data-show="${targetKey}"]`);
                
                conditionalElements.forEach(el => {
                    el.style.display = condition ? '' : 'none';
                });
            }
        });
    }

    // Инициализация компонента
    async initializeComponent(element, componentName, data, options) {
        // Устанавливаем data-атрибуты из данных
        Object.keys(data).forEach(key => {
            if (typeof data[key] === 'string' || typeof data[key] === 'number') {
                element.setAttribute(`data-${key}`, data[key]);
            }
        });

        // Добавляем обработчики событий
        this.setupEventListeners(element, componentName);

        // Загружаем JS контроллер компонента если есть
        try {
            await this.loadComponentScript(componentName, element, data);
        } catch (error) {
            // JS контроллер опционален
            console.warn(`ComponentLoader: JS контроллер для "${componentName}" не найден`);
        }

        // Сохраняем экземпляр
        const instanceId = options.id || `${componentName}_${Date.now()}`;
        this.instances.set(instanceId, {
            element,
            componentName,
            data,
            options
        });

        element.setAttribute('data-instance-id', instanceId);
    }

    // Загрузка JS контроллера компонента
    async loadComponentScript(componentName, element, data) {
        const scriptPath = `/js/components/${componentName}.js`;
        
        try {
            const module = await import(scriptPath);
            
            if (module.default && typeof module.default === 'function') {
                // Создаем экземпляр контроллера
                const controller = new module.default(element, data);
                
                // Сохраняем ссылку на контроллер
                element._controller = controller;
                
                // Вызываем init если есть
                if (controller.init && typeof controller.init === 'function') {
                    await controller.init();
                }
            }
        } catch (error) {
            // Игнорируем ошибку - контроллер опционален
            throw error;
        }
    }

    // Настройка базовых обработчиков событий
    setupEventListeners(element, componentName) {
        // Обработчики кликов с data-action
        element.addEventListener('click', (e) => {
            const actionElement = e.target.closest('[data-action]');
            if (actionElement) {
                const action = actionElement.getAttribute('data-action');
                EventBus.emit(`component:action:${action}`, {
                    element: actionElement,
                    component: element,
                    componentName,
                    event: e
                });
            }
        });

        // Обработчики форм с data-form
        const forms = element.querySelectorAll('[data-form]');
        forms.forEach(form => {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                const formName = form.getAttribute('data-form');
                const formData = new FormData(form);
                const data = Object.fromEntries(formData);
                
                EventBus.emit(`component:form:${formName}`, {
                    form,
                    data,
                    component: element,
                    componentName,
                    event: e
                });
            });
        });
    }

    // Удаление компонента
    destroy(instanceId) {
        if (this.instances.has(instanceId)) {
            const instance = this.instances.get(instanceId);
            
            // Вызываем destroy у контроллера если есть
            if (instance.element._controller?.destroy) {
                instance.element._controller.destroy();
            }

            // Удаляем из DOM
            if (instance.element.parentNode) {
                instance.element.parentNode.removeChild(instance.element);
            }

            // Удаляем из instances
            this.instances.delete(instanceId);

            EventBus.emit('component:destroyed', { instanceId, instance });
        }
    }

    // Получение экземпляра по ID
    getInstance(instanceId) {
        return this.instances.get(instanceId);
    }

    // Получение всех экземпляров компонента
    getInstancesByComponent(componentName) {
        const instances = [];
        this.instances.forEach((instance, id) => {
            if (instance.componentName === componentName) {
                instances.push({ id, ...instance });
            }
        });
        return instances;
    }

    // Очистка кеша
    clearCache() {
        this.cache.clear();
    }

    // Предзагрузка компонентов
    async preload(componentNames) {
        const promises = componentNames.map(name => this.loadTemplate(name));
        return Promise.all(promises);
    }
}

// Создаем глобальный instance
window.ComponentLoader = new ComponentLoader();

// Удобные алиасы
window.loadComponent = (name, container, data, options) => 
    ComponentLoader.render(name, container, data, options);

window.createComponent = (name, data, options) => 
    ComponentLoader.create(name, data, options);