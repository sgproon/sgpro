/**
 * SG Pro PWA - IndexedDB Database Layer
 * Handles all local storage operations with offline-first approach
 */

class Database {
    constructor() {
        this.dbName = 'SGProDB';
        this.dbVersion = 1;
        this.db = null;
    }

    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.dbVersion);

            request.onerror = (event) => {
                console.error('[DB] Error opening database:', event.target.error);
                reject(event.target.error);
            };

            request.onsuccess = (event) => {
                this.db = event.target.result;
                console.log('[DB] Database opened successfully');
                resolve(this.db);
            };

            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                console.log('[DB] Upgrading database...');

                // Products store
                if (!db.objectStoreNames.contains('products')) {
                    const productsStore = db.createObjectStore('products', { keyPath: 'id', autoIncrement: true });
                    productsStore.createIndex('code', 'code', { unique: true });
                    productsStore.createIndex('category', 'category', { unique: false });
                    productsStore.createIndex('name', 'name', { unique: false });
                }

                // Sales store
                if (!db.objectStoreNames.contains('sales')) {
                    const salesStore = db.createObjectStore('sales', { keyPath: 'id', autoIncrement: true });
                    salesStore.createIndex('customer', 'customer', { unique: false });
                    salesStore.createIndex('date', 'date', { unique: false });
                    salesStore.createIndex('status', 'status', { unique: false });
                }

                // Expenses store
                if (!db.objectStoreNames.contains('expenses')) {
                    const expensesStore = db.createObjectStore('expenses', { keyPath: 'id', autoIncrement: true });
                    expensesStore.createIndex('category', 'category', { unique: false });
                    expensesStore.createIndex('date', 'date', { unique: false });
                }

                // Users store
                if (!db.objectStoreNames.contains('users')) {
                    const usersStore = db.createObjectStore('users', { keyPath: 'id', autoIncrement: true });
                    usersStore.createIndex('username', 'username', { unique: true });
                    usersStore.createIndex('email', 'email', { unique: true });
                }

                // Sync queue store
                if (!db.objectStoreNames.contains('sync_queue')) {
                    const syncStore = db.createObjectStore('sync_queue', { keyPath: 'id', autoIncrement: true });
                    syncStore.createIndex('timestamp', 'timestamp', { unique: false });
                    syncStore.createIndex('type', 'type', { unique: false });
                }

                // Logs store
                if (!db.objectStoreNames.contains('logs')) {
                    const logsStore = db.createObjectStore('logs', { keyPath: 'id', autoIncrement: true });
                    logsStore.createIndex('timestamp', 'timestamp', { unique: false });
                    logsStore.createIndex('type', 'type', { unique: false });
                    logsStore.createIndex('module', 'module', { unique: false });
                }

                // Settings store
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }

                console.log('[DB] Database upgrade complete');
            };
        });
    }

    // Generic CRUD operations
    async add(storeName, data) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.add(data);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async put(storeName, data) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.put(data);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async get(storeName, id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.get(id);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getAll(storeName) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async delete(storeName, id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async clear(storeName) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getByIndex(storeName, indexName, value) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const index = store.index(indexName);
            const request = index.get(value);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async getAllByIndex(storeName, indexName, value) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const index = store.index(indexName);
            const request = index.getAll(value);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    async clearStore(storeName) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async clearAllData() {
        console.log('[DB] Clearing all data for restore...');
        await this.clearStore('products');
        await this.clearStore('sales');
        await this.clearStore('expenses');
        await this.clearStore('users');
        // Don't clear logs - keep audit trail
        console.log('[DB] All data cleared');
    }

    // Product operations
    async addProduct(product) {
        const margin = product.price > 0 ? ((product.price - product.cost) / product.price * 100).toFixed(2) : 0;
        return this.add('products', { ...product, margin, createdAt: new Date().toISOString() });
    }

    async updateProduct(product) {
        const margin = product.price > 0 ? ((product.price - product.cost) / product.price * 100).toFixed(2) : 0;
        return this.put('products', { ...product, margin, updatedAt: new Date().toISOString() });
    }

    async getProduct(id) {
        return this.get('products', id);
    }

    async getAllProducts() {
        return this.getAll('products');
    }

    async deleteProduct(id) {
        return this.delete('products', id);
    }

    // Sale operations
    async addSale(sale) {
        const syncItem = {
            type: 'CREATE_SALE',
            payload: sale,
            timestamp: Date.now(),
            synced: false
        };
        await this.add('sync_queue', syncItem);
        return this.add('sales', { ...sale, status: sale.status || 'completed', createdAt: new Date().toISOString() });
    }

    async updateSale(sale) {
        return this.put('sales', { ...sale, updatedAt: new Date().toISOString() });
    }

    async getSale(id) {
        return this.get('sales', id);
    }

    async getAllSales() {
        return this.getAll('sales');
    }

    async deleteSale(id) {
        return this.delete('sales', id);
    }

    // Expense operations
    async addExpense(expense) {
        const syncItem = {
            type: 'CREATE_EXPENSE',
            payload: expense,
            timestamp: Date.now(),
            synced: false
        };
        await this.add('sync_queue', syncItem);
        return this.add('expenses', { ...expense, createdAt: new Date().toISOString() });
    }

    async updateExpense(expense) {
        return this.put('expenses', { ...expense, updatedAt: new Date().toISOString() });
    }

    async getExpense(id) {
        return this.get('expenses', id);
    }

    async getAllExpenses() {
        return this.getAll('expenses');
    }

    async deleteExpense(id) {
        return this.delete('expenses', id);
    }

    // User operations
    async addUser(user) {
        return this.add('users', { 
            ...user, 
            createdAt: new Date().toISOString(),
            subscription: {
                enabled: false,  // Se true, limita acesso por dias
                startDate: null,
                endDate: null,
                gracePeriodDays: 3,
                lastCheckIn: null
            }
        });
    }

    async updateUser(user) {
        return this.put('users', { ...user, updatedAt: new Date().toISOString() });
    }

    async updateUserSubscription(userId, subscriptionData) {
        const user = await this.get('users', userId);
        if (user) {
            user.subscription = { ...user.subscription, ...subscriptionData };
            user.updatedAt = new Date().toISOString();
            return this.put('users', user);
        }
        return Promise.reject('User not found');
    }

    async getUser(id) {
        return this.get('users', id);
    }

    async getUserByUsername(username) {
        return this.getByIndex('users', 'username', username);
    }

    async getAllUsers() {
        return this.getAll('users');
    }

    async deleteUser(id) {
        return this.delete('users', id);
    }

    // Log operations
    async addLog(log) {
        return this.add('logs', { ...log, timestamp: new Date().toISOString() });
    }

    async getAllLogs() {
        return this.getAll('logs');
    }

    async getLogsByFilter(type, module) {
        const logs = await this.getAllLogs();
        return logs.filter(log => {
            if (type && type !== 'all' && log.type !== type) return false;
            if (module && module !== 'all' && log.module !== module) return false;
            return true;
        });
    }

    // Sync queue operations
    async addToSyncQueue(item) {
        return this.add('sync_queue', { ...item, timestamp: Date.now(), synced: false });
    }

    async getSyncQueue() {
        return this.getAll('sync_queue');
    }

    async markSynced(id) {
        const item = await this.get('sync_queue', id);
        if (item) {
            return this.put('sync_queue', { ...item, synced: true, syncedAt: new Date().toISOString() });
        }
    }

    async removeFromSyncQueue(id) {
        return this.delete('sync_queue', id);
    }

    async clearSyncedItems() {
        const items = await this.getSyncQueue();
        for (const item of items) {
            if (item.synced) {
                await this.removeFromSyncQueue(item.id);
            }
        }
    }

    // Settings operations
    async getSetting(key) {
        const setting = await this.get('settings', key);
        return setting?.value;
    }

    async setSetting(key, value) {
        return this.put('settings', { key, value });
    }

    // Statistics
    async getStatistics() {
        const products = await this.getAllProducts();
        const sales = await this.getAllSales();
        const expenses = await this.getAllExpenses();

        const totalRevenue = sales.reduce((sum, sale) => sum + sale.total, 0);
        const totalCost = sales.reduce((sum, sale) => sum + (sale.cost || 0), 0);
        const totalExpenses = expenses.reduce((sum, exp) => sum + exp.value, 0);
        const totalProfit = totalRevenue - totalCost - totalExpenses;

        return {
            productsCount: products.length,
            salesCount: sales.length,
            expensesCount: expenses.length,
            totalRevenue,
            totalCost,
            totalExpenses,
            totalProfit,
            recentSales: sales.slice(-5).reverse()
        };
    }

    // Seed initial data
    async seedInitialData() {
        const products = await this.getAllProducts();
        if (products.length === 0) {
            console.log('[DB] Seeding initial data...');

            // Default users with subscription fields
            const users = [
                { 
                    username: 'Aprilm4ster', password: 'Ilum1n4do', name: 'Administrador', email: 'admin@sgpro.com', 
                    profile: 'administrador', 
                    permissions: ['manage_products', 'manage_sales', 'manage_expenses', 'manage_users', 'manage_settings', 'view_reports'], 
                    status: 'active',
                    subscription: { enabled: false, startDate: null, endDate: null, gracePeriodDays: 0, lastCheckIn: null }
                },
                { 
                    username: 'gerente', password: 'g3ren3t34', name: 'Gerente', email: 'gerente@sgpro.com', 
                    profile: 'gerente', 
                    permissions: ['manage_products', 'manage_sales', 'manage_expenses', 'view_reports'], 
                    status: 'active',
                    subscription: { enabled: true, startDate: Date.now(), endDate: Date.now() + (30 * 24 * 60 * 60 * 1000), gracePeriodDays: 3, lastCheckIn: null }
                },
                { 
                    username: 'ney', password: 'nye123456', name: 'Operador', email: 'operador@sgpro.com', 
                    profile: 'operador', 
                    permissions: ['create_sales', 'view_reports'], 
                    status: 'active',
                    subscription: { enabled: true, startDate: Date.now(), endDate: Date.now() + (30 * 24 * 60 * 60 * 1000), gracePeriodDays: 3, lastCheckIn: null }
                }
            ];

            for (const user of users) {
                await this.addUser(user);
            }

            // Sample products
            const sampleProducts = [
                { code: 'PRD001', name: 'Smartphone X', category: 'eletronicos', cost: 500, price: 899.99, stock: 50, description: 'Smartphone de última geração' },
                { code: 'PRD002', name: 'Notebook Pro', category: 'eletronicos', cost: 1200, price: 1999.99, stock: 25, description: 'Notebook profissional' },
                { code: 'PRD003', name: 'Camiseta Basic', category: 'roupas', cost: 15, price: 49.99, stock: 200, description: 'Camiseta de algodão' },
                { code: 'PRD004', name: 'Água Mineral', category: 'bebidas', cost: 2, price: 5.99, stock: 500, description: 'Garrafa 500ml' },
                { code: 'PRD005', name: 'Arroz 5kg', category: 'alimentos', cost: 12, price: 24.99, stock: 100, description: 'Arroz tipo 1' }
            ];

            for (const product of sampleProducts) {
                await this.addProduct(product);
            }

            // Add log
            await this.addLog({ type: 'system', module: 'system', user: 'System', description: 'Banco de dados inicializado com dados de demonstração' });

            console.log('[DB] Initial data seeded successfully');
        }
    }
}

// Export instance
const db = new Database();
