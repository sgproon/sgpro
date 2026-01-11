/**
 * SG Pro PWA - Main Application
 * Handles UI, routing, and business logic
 * Version 2.0 - Complete Fix
 */

class App {
    constructor() {
        this.currentPage = 'dashboard';
        this.currentUser = null;
        this.isOnline = navigator.onLine;
        this.saleItems = [];
        this.charts = {};
        this.deferredPrompt = null;
        this.isInitialized = false;
        this.lastSaleData = null; // Store last sale for invoice
        
        // Permission constants
        this.PERMISSIONS = {
            MANAGE_PRODUCTS: 'manage_products',
            MANAGE_SALES: 'manage_sales',
            CREATE_SALES: 'create_sales',
            MANAGE_EXPENSES: 'manage_expenses',
            MANAGE_USERS: 'manage_users',
            MANAGE_SETTINGS: 'manage_settings',
            VIEW_REPORTS: 'view_reports'
        };
    }

    hasPermission(permission) {
        // Check if user is logged in
        if (!this.currentUser) {
            return false;
        }
        
        // Administrators have full access
        if (this.currentUser.profile === 'administrador') {
            return true;
        }
        
        // Check if the user has the specific permission
        return this.currentUser.permissions?.includes(permission) || false;
    }

    hasAnyPermission(permissions) {
        return permissions.some(p => this.hasPermission(p));
    }

    hasAllPermissions(permissions) {
        return permissions.every(p => this.hasPermission(p));
    }

    requirePermission(permission, message = 'Sem permissão para esta ação') {
        if (!this.hasPermission(permission)) {
            this.showToast(message, 'warning');
            return false;
        }
        return true;
    }

    async init() {
        if (this.isInitialized) return;
        
        console.log('[App] Initializing SG Pro PWA v2.0...');
        this.showToast('A carregar...', 'info');

        try {
            // Initialize database
            await db.init();
            await db.seedInitialData();
            console.log('[App] Database initialized');

            // Setup event listeners
            this.setupEventListeners();
            this.setupKeyboardShortcuts();

            // Check authentication
            await this.checkAuth();

            // Setup online/offline detection
            this.setupNetworkDetection();

            // Setup PWA install prompt
            this.setupInstallPrompt();

            // Register service worker message handler
            this.setupServiceWorkerHandler();

            // Setup product import functionality
            this.setupProductImport();

            this.isInitialized = true;
            console.log('[App] Initialization complete');
            
            if (this.currentUser) {
                this.showToast(`Bem-vindo, ${this.currentUser.name}!`, 'success');
            }
        } catch (error) {
            console.error('[App] Initialization error:', error);
            this.showToast('Erro ao inicializar aplicação', 'error');
        }
    }

    setupEventListeners() {
        console.log('[App] Setting up event listeners...');

        // Login form
        const loginForm = document.getElementById('login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }

        // Clear error state when user starts typing
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');

        if (usernameInput) {
            usernameInput.addEventListener('input', () => {
                usernameInput.classList.remove('error');
                const errorEl = document.getElementById('login-error');
                if (errorEl) errorEl.classList.add('hidden');
            });
        }

        if (passwordInput) {
            passwordInput.addEventListener('input', () => {
                passwordInput.classList.remove('error');
                const errorEl = document.getElementById('login-error');
                if (errorEl) errorEl.classList.add('hidden');
            });

            passwordInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const loginForm = document.getElementById('login-form');
                    if (loginForm) loginForm.dispatchEvent(new Event('submit'));
                }
            });
        }

        // Logout button
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', () => this.handleLogout());
        }

        // Navigation - Fixed event delegation
        document.addEventListener('click', (e) => {
            const navItem = e.target.closest('[data-page]');
            if (navItem) {
                e.preventDefault();
                this.navigateTo(navItem.dataset.page);
            }
        });

        // Modal close buttons
        document.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal-close') || 
                e.target.classList.contains('modal-cancel') || 
                e.target.classList.contains('modal-close-btn')) {
                this.closeAllModals();
            }
        });

        // Modal overlay click to close
        const modalOverlay = document.getElementById('modal-overlay');
        if (modalOverlay) {
            modalOverlay.addEventListener('click', (e) => {
                if (e.target === modalOverlay) this.closeAllModals();
            });
        }

        // Invoice PDF download button
        const downloadInvoicePdfBtn = document.getElementById('download-invoice-pdf');
        if (downloadInvoicePdfBtn) {
            downloadInvoicePdfBtn.addEventListener('click', () => this.generateInvoicePDF());
        }

        // Sidebar overlay click to close menu
        const sidebarOverlay = document.getElementById('sidebar-overlay');
        if (sidebarOverlay) {
            sidebarOverlay.addEventListener('click', () => {
                this.closeMobileMenu();
            });
        }

        // Escape key to close modals
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeAllModals();
                this.closeMobileMenu();
            }
        });

        // New Product button
        const newProductBtn = document.getElementById('new-product-btn');
        if (newProductBtn) {
            newProductBtn.addEventListener('click', () => {
                if (this.hasPermission(this.PERMISSIONS.MANAGE_PRODUCTS)) {
                    this.openProductModal();
                } else {
                    this.showToast('Sem permissão para adicionar produtos', 'warning');
                }
            });
        }

        // Product form
        const productForm = document.getElementById('product-form');
        if (productForm) {
            productForm.addEventListener('submit', (e) => this.handleProductSubmit(e));
        }

        const productCost = document.getElementById('product-cost');
        const productPrice = document.getElementById('product-price');
        if (productCost) productCost.addEventListener('input', () => this.calculateMargin());
        if (productPrice) productPrice.addEventListener('input', () => this.calculateMargin());

        // New Sale buttons
        const newSaleBtns = document.querySelectorAll('#new-sale-btn, #new-sale-page-btn');
        newSaleBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                if (this.hasAnyPermission([this.PERMISSIONS.CREATE_SALES, this.PERMISSIONS.MANAGE_SALES])) {
                    this.openSaleModal();
                } else {
                    this.showToast('Sem permissão para criar vendas', 'warning');
                }
            });
        });

        // Sale form
        const saleForm = document.getElementById('sale-form');
        if (saleForm) {
            saleForm.addEventListener('submit', (e) => this.handleSaleSubmit(e));
        }

        const addSaleItemBtn = document.getElementById('add-sale-item');
        if (addSaleItemBtn) {
            addSaleItemBtn.addEventListener('click', () => this.addSaleItem());
        }

        // New Expense button
        const newExpenseBtn = document.getElementById('new-expense-btn');
        if (newExpenseBtn) {
            newExpenseBtn.addEventListener('click', () => {
                if (this.hasPermission(this.PERMISSIONS.MANAGE_EXPENSES)) {
                    this.openExpenseModal();
                } else {
                    this.showToast('Sem permissão para adicionar despesas', 'warning');
                }
            });
        }

        // Expense form
        const expenseForm = document.getElementById('expense-form');
        if (expenseForm) {
            expenseForm.addEventListener('submit', (e) => this.handleExpenseSubmit(e));
        }

        // New User button
        const newUserBtn = document.getElementById('new-user-btn');
        if (newUserBtn) {
            newUserBtn.addEventListener('click', () => {
                if (this.hasPermission(this.PERMISSIONS.MANAGE_USERS)) {
                    this.openUserModal();
                } else {
                    this.showToast('Sem permissão para gerenciar usuários', 'warning');
                }
            });
        }

        // User form
        const userForm = document.getElementById('user-form');
        if (userForm) {
            userForm.addEventListener('submit', (e) => this.handleUserSubmit(e));
        }

        // Subscription form
        const subscriptionForm = document.getElementById('subscription-form');
        if (subscriptionForm) {
            subscriptionForm.addEventListener('submit', (e) => this.handleSubscriptionSubmit(e));
            
            // Update days display when dates change
            const startDateInput = document.getElementById('subscription-start-date');
            const endDateInput = document.getElementById('subscription-end-date');
            const disableInput = document.getElementById('subscription-disable');
            
            if (startDateInput) startDateInput.addEventListener('change', () => this.updateSubscriptionDaysDisplay());
            if (endDateInput) endDateInput.addEventListener('change', () => this.updateSubscriptionDaysDisplay());
            if (disableInput) disableInput.addEventListener('change', () => this.updateSubscriptionDaysDisplay());
        }

        // Backup button (old settings page)
        const backupBtn = document.getElementById('backup-btn');
        if (backupBtn) {
            backupBtn.addEventListener('click', () => this.handleBackup());
        }

        // Backup/Sync nav item and modal
        const navBackup = document.getElementById('nav-backup');
        if (navBackup) {
            navBackup.addEventListener('click', (e) => {
                e.preventDefault();
                this.openBackupModal();
            });
        }

        const btnExportBackup = document.getElementById('btn-export-backup');
        if (btnExportBackup) {
            btnExportBackup.addEventListener('click', () => this.exportFullBackup());
        }

        const btnSelectBackup = document.getElementById('btn-select-backup');
        const backupFileInput = document.getElementById('backup-file-input');
        if (btnSelectBackup && backupFileInput) {
            btnSelectBackup.addEventListener('click', () => backupFileInput.click());
            backupFileInput.addEventListener('change', (e) => this.handleBackupFileSelect(e));
        }

        const btnRestoreMerge = document.getElementById('btn-restore-merge');
        if (btnRestoreMerge) {
            btnRestoreMerge.addEventListener('click', () => this.restoreBackup('merge'));
        }

        const btnRestoreReplace = document.getElementById('btn-restore-replace');
        if (btnRestoreReplace) {
            btnRestoreReplace.addEventListener('click', () => this.restoreBackup('replace'));
        }

        // Report buttons
        const generateReportBtn = document.getElementById('generate-report-btn');
        if (generateReportBtn) {
            generateReportBtn.addEventListener('click', () => this.generateReport());
        }

        const exportPdfBtn = document.getElementById('export-pdf-btn');
        if (exportPdfBtn) {
            exportPdfBtn.addEventListener('click', () => this.exportReport('pdf'));
        }

        const exportCsvBtn = document.getElementById('export-csv-btn');
        if (exportCsvBtn) {
            exportCsvBtn.addEventListener('click', () => this.exportReport('csv'));
        }

        // Log buttons
        const clearLogsBtn = document.getElementById('clear-logs-btn');
        if (clearLogsBtn) {
            clearLogsBtn.addEventListener('click', () => this.clearLogs());
        }

        const exportLogsCsvBtn = document.getElementById('export-logs-csv-btn');
        if (exportLogsCsvBtn) {
            exportLogsCsvBtn.addEventListener('click', () => this.exportLogs('csv'));
        }

        const exportLogsPdfBtn = document.getElementById('export-logs-pdf-btn');
        if (exportLogsPdfBtn) {
            exportLogsPdfBtn.addEventListener('click', () => this.exportLogs('pdf'));
        }

        // Log filters
        const logTypeFilter = document.getElementById('log-type-filter');
        const logModuleFilter = document.getElementById('log-module-filter');
        if (logTypeFilter) logTypeFilter.addEventListener('change', () => this.loadLogs());
        if (logModuleFilter) logModuleFilter.addEventListener('change', () => this.loadLogs());

        // Mobile menu toggle
        const menuToggle = document.getElementById('menu-toggle');
        if (menuToggle) {
            menuToggle.addEventListener('click', () => this.toggleMobileMenu());
        }

        console.log('[App] Event listeners setup complete');
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Alt + 1-7 for navigation
            if (e.altKey && e.key >= '1' && e.key <= '7') {
                e.preventDefault();
                const pages = ['dashboard', 'products', 'sales', 'expenses', 'reports', 'users', 'logs'];
                this.navigateTo(pages[parseInt(e.key) - 1]);
            }
        });

        // Window resize handler for mobile responsiveness
        window.addEventListener('resize', () => {
            this.handleResize();
        });

        // Initial resize check
        this.handleResize();
    }

    handleResize() {
        const isMobile = window.innerWidth <= 768;
        const mobileHeader = document.getElementById('mobile-header');
        const sidebar = document.getElementById('sidebar');

        if (isMobile) {
            // Show mobile header
            if (mobileHeader) {
                mobileHeader.classList.remove('hidden');
                mobileHeader.classList.add('visible');
            }
        } else {
            // Hide mobile header on desktop
            if (mobileHeader) {
                mobileHeader.classList.add('hidden');
                mobileHeader.classList.remove('visible');
            }

            // Close mobile sidebar on desktop
            if (sidebar && sidebar.classList.contains('active')) {
                sidebar.classList.remove('active');
                const overlay = document.getElementById('sidebar-overlay');
                if (overlay) {
                    overlay.classList.remove('active');
                }
            }
        }
    }

    setupNetworkDetection() {
        window.addEventListener('online', () => {
            this.isOnline = true;
            this.updateConnectionStatus();
            this.showToast('Conexão restaurada!', 'success');
            this.syncOfflineData();
        });

        window.addEventListener('offline', () => {
            this.isOnline = false;
            this.updateConnectionStatus();
            this.showToast('Você está offline. Os dados serão sincronizados automaticamente.', 'warning');
        });

        this.updateConnectionStatus();
    }

    updateConnectionStatus() {
        const statusEl = document.getElementById('connection-status');
        if (statusEl) {
            statusEl.className = `connection-status ${this.isOnline ? 'online' : 'offline'}`;
            statusEl.innerHTML = this.isOnline
                ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>'
                : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4c-1.48 0-2.85.43-4.01 1.17l1.46 1.46C10.21 6.23 11.08 6 12 6c3.04 0 5.5 2.46 5.5 5.5v.5H19c1.66 0 3 1.34 3 3 0 1.13-.64 2.11-1.56 2.62l1.45 1.45C23.16 18.16 24 16.68 24 15c0-2.64-2.05-4.78-4.65-4.96zM3 5.27l2.75 2.74C2.56 8.15 0 10.77 0 14c0 3.31 2.69 6 6 6h11.73l2 2L21 20.73 4.27 4 3 5.27zM7.73 10l8 8H6c-2.21 0-4-1.79-4-4s1.79-4 4-4h1.73z"/></svg>';
        }
    }

    setupInstallPrompt() {
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            this.deferredPrompt = e;
            
            // Show the install nav item
            const installNavItem = document.getElementById('nav-install');
            if (installNavItem) {
                installNavItem.classList.remove('hidden');
            }
            
            // Also show the install prompt banner if it exists
            const installPrompt = document.getElementById('install-prompt');
            if (installPrompt) installPrompt.classList.remove('hidden');
        });

        const installBtn = document.getElementById('install-btn');
        if (installBtn) {
            installBtn.addEventListener('click', async () => {
                if (this.deferredPrompt) {
                    this.deferredPrompt.prompt();
                    const { outcome } = await this.deferredPrompt.userChoice;
                    console.log('Install outcome:', outcome);
                    this.deferredPrompt = null;
                    const installPrompt = document.getElementById('install-prompt');
                    if (installPrompt) installPrompt.classList.add('hidden');
                }
            });
        }

        const dismissInstall = document.getElementById('dismiss-install');
        if (dismissInstall) {
            dismissInstall.addEventListener('click', () => {
                const installPrompt = document.getElementById('install-prompt');
                if (installPrompt) installPrompt.classList.add('hidden');
            });
        }

        // Install nav item handler
        const installNavItem = document.getElementById('nav-install');
        if (installNavItem) {
            installNavItem.addEventListener('click', async (e) => {
                e.preventDefault();
                if (this.deferredPrompt) {
                    this.deferredPrompt.prompt();
                    const { outcome } = await this.deferredPrompt.userChoice;
                    console.log('Install outcome:', outcome);
                    
                    if (outcome === 'accepted') {
                        this.showToast('Obrigado por instalar o SG Pro!', 'success');
                    }
                    
                    this.deferredPrompt = null;
                    installNavItem.classList.add('hidden');
                    
                    const installPrompt = document.getElementById('install-prompt');
                    if (installPrompt) installPrompt.classList.add('hidden');
                } else {
                    // Check if app is already installed
                    if (window.matchMedia('(display-mode: standalone)').matches) {
                        this.showToast('O SG Pro já está instalado!', 'info');
                    } else {
                        // Show instructions for manual installation
                        this.showToast('Para instalar: use o menu do navegador (Compartilhar > Adicionar à tela inicial)', 'info');
                    }
                }
            });
        }
    }

    setupServiceWorkerHandler() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', (event) => {
                if (event.data.type === 'SYNC_REQUIRED') {
                    this.syncOfflineData();
                }
            });
        }
    }

    async checkAuth() {
        try {
            const savedUser = await db.getSetting('currentUser');
            if (savedUser) {
                this.currentUser = savedUser;
                this.showMainApp();
            } else {
                this.showLoginScreen();
            }
        } catch (error) {
            console.error('[App] Auth check error:', error);
            this.showLoginScreen();
        }
    }

    async migrateSalesStatus() {
        // Migration: Update any pending sales to completed
        try {
            const sales = await db.getAllSales();
            const pendingSales = sales.filter(s => s.status === 'pending');
            
            if (pendingSales.length > 0) {
                console.log(`[App] Migrating ${pendingSales.length} pending sales to completed...`);
                
                for (const sale of pendingSales) {
                    await db.updateSale({ ...sale, status: 'completed' });
                }
                
                this.showToast(`${pendingSales.length} vendas atualizadas para concluídas`, 'success');
                
                // Reload sales if on sales page
                if (document.getElementById('page-sales')?.classList.contains('active')) {
                    await this.loadSales();
                }
            }
        } catch (error) {
            console.error('[App] Migration error:', error);
        }
    }

    showLoginScreen() {
        const loginScreen = document.getElementById('login-screen');
        const mainScreen = document.getElementById('main-screen');
        
        if (loginScreen) loginScreen.classList.add('active');
        if (mainScreen) mainScreen.classList.remove('active');
        
        // Focus on username field
        setTimeout(() => {
            const usernameInput = document.getElementById('username');
            if (usernameInput) usernameInput.focus();
        }, 100);
    }

    showMainApp() {
        const loginScreen = document.getElementById('login-screen');
        const mainScreen = document.getElementById('main-screen');
        
        if (loginScreen) loginScreen.classList.remove('active');
        if (mainScreen) mainScreen.classList.add('active');
        
        this.updateUserInfo();
        this.updateUIPermissions();
        this.loadPage(this.currentPage);
        
        // Run data migration
        this.migrateSalesStatus();
        
        // Handle subscription status
        if (this.subscriptionValidation) {
            if (this.subscriptionValidation.status === 'blocked') {
                this.showSubscriptionLockScreen(this.subscriptionValidation);
            } else if (this.subscriptionValidation.status === 'warning' || this.subscriptionValidation.status === 'notice') {
                this.showSubscriptionBanner(this.subscriptionValidation);
            }
        }

        // Check if mobile
        if (window.innerWidth <= 768) {
            const sidebar = document.getElementById('sidebar');
            if (sidebar) sidebar.classList.remove('active');
        }
    }

    updateUserInfo() {
        if (!this.currentUser) return;
        
        const avatar = document.querySelector('.user-avatar');
        const name = document.querySelector('.user-name');
        const role = document.querySelector('.user-role');

        if (avatar) avatar.textContent = this.currentUser.name.charAt(0).toUpperCase();
        if (name) name.textContent = this.currentUser.name;
        if (role) role.textContent = this.formatProfile(this.currentUser.profile);
    }

    updateUIPermissions() {
        // Hide/Show action buttons based on permissions
        const newProductBtn = document.getElementById('new-product-btn');
        const newExpenseBtn = document.getElementById('new-expense-btn');
        const newUserBtn = document.getElementById('new-user-btn');
        const backupBtn = document.getElementById('backup-btn');
        const clearLogsBtn = document.getElementById('clear-logs-btn');

        // Product management
        if (newProductBtn) {
            newProductBtn.style.display = this.hasPermission(this.PERMISSIONS.MANAGE_PRODUCTS) ? 'inline-flex' : 'none';
        }

        // Expense management
        if (newExpenseBtn) {
            newExpenseBtn.style.display = this.hasPermission(this.PERMISSIONS.MANAGE_EXPENSES) ? 'inline-flex' : 'none';
        }

        // User management
        if (newUserBtn) {
            newUserBtn.style.display = this.hasPermission(this.PERMISSIONS.MANAGE_USERS) ? 'inline-flex' : 'none';
        }

        // Settings (backup)
        if (backupBtn) {
            backupBtn.style.display = this.hasPermission(this.PERMISSIONS.MANAGE_SETTINGS) ? 'inline-flex' : 'none';
        }

        // Logs management
        if (clearLogsBtn) {
            clearLogsBtn.style.display = this.hasPermission(this.PERMISSIONS.MANAGE_SETTINGS) ? 'inline-flex' : 'none';
        }

        // Hide navigation items user doesn't have access to
        const navItems = document.querySelectorAll('.nav-item[data-page]');
        navItems.forEach(item => {
            const page = item.dataset.page;
            let hasAccess = false;

            switch (page) {
                case 'products':
                    hasAccess = this.hasPermission(this.PERMISSIONS.MANAGE_PRODUCTS) || 
                               this.hasAnyPermission([this.PERMISSIONS.MANAGE_PRODUCTS, this.PERMISSIONS.MANAGE_SALES, this.PERMISSIONS.MANAGE_EXPENSES]);
                    break;
                case 'expenses':
                    hasAccess = this.hasPermission(this.PERMISSIONS.MANAGE_EXPENSES);
                    break;
                case 'users':
                    hasAccess = this.hasPermission(this.PERMISSIONS.MANAGE_USERS);
                    break;
                case 'logs':
                    hasAccess = this.hasPermission(this.PERMISSIONS.MANAGE_SETTINGS);
                    break;
                default:
                    hasAccess = true; // dashboard, sales, reports are always accessible
            }

            if (!hasAccess) {
                item.style.display = 'none';
            } else {
                item.style.display = '';
            }
        });
    }

    async handleLogin(e) {
        e.preventDefault();
        
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const errorEl = document.getElementById('login-error');
        
        if (!usernameInput || !passwordInput) return;

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        // Validation
        if (!username) {
            this.showLoginError('Por favor, digite o nome de usuário');
            usernameInput.classList.add('error');
            usernameInput.focus();
            return;
        }

        if (!password) {
            this.showLoginError('Por favor, digite a senha');
            passwordInput.classList.add('error');
            passwordInput.focus();
            return;
        }

        // Show loading state
        const loginBtn = document.getElementById('login-btn');
        const btnText = loginBtn?.querySelector('.btn-text');
        const btnLoading = loginBtn?.querySelector('.btn-loading');
        
        if (btnText) btnText.classList.add('hidden');
        if (btnLoading) btnLoading.classList.remove('hidden');
        if (loginBtn) loginBtn.disabled = true;

        if (errorEl) errorEl.classList.add('hidden');

        try {
            // Simulate network delay for better UX
            await new Promise(resolve => setTimeout(resolve, 800));

            const user = await db.getUserByUsername(username);

            if (user && user.password === password) {
                if (user.status !== 'active') {
                    this.showLoginError('Usuário inativo. Contacte o administrador.');
                    this.resetLoginButton();
                    return;
                }

                // Validate subscription
                const validation = await this.validateAndLogin(user);
                
                if (validation.status === 'blocked') {
                    this.showLoginError(validation.message);
                    this.resetLoginButton();
                    return;
                }

                this.currentUser = user;
                this.subscriptionValidation = validation;
                await db.setSetting('currentUser', user);

                // Log login
                await db.addLog({
                    type: 'login',
                    module: 'system',
                    user: user.name,
                    description: `Login realizado com sucesso`
                });

                this.showMainApp();
                this.showToast(`Bem-vindo, ${user.name}!`, 'success');
            } else {
                this.showLoginError('Usuário ou senha inválidos');
                this.shakeElement(document.getElementById('login-form'));
                this.resetLoginButton();
            }
        } catch (error) {
            console.error('Login error:', error);
            this.showLoginError('Erro ao realizar login. Tente novamente.');
            this.resetLoginButton();
        }
    }

    showLoginError(message) {
        const errorEl = document.getElementById('login-error');
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }

    resetLoginButton() {
        const loginBtn = document.getElementById('login-btn');
        const btnText = loginBtn?.querySelector('.btn-text');
        const btnLoading = loginBtn?.querySelector('.btn-loading');
        
        if (btnText) btnText.classList.remove('hidden');
        if (btnLoading) btnLoading.classList.add('hidden');
        if (loginBtn) loginBtn.disabled = false;
    }

    shakeElement(element) {
        if (!element) return;
        element.style.animation = 'none';
        element.offsetHeight;
        element.style.animation = 'shake 0.5s ease-in-out';
    }

    async handleLogout() {
        if (this.currentUser) {
            await db.addLog({
                type: 'login',
                module: 'system',
                user: this.currentUser.name,
                description: `Logout realizado`
            });
        }

        this.currentUser = null;
        await db.setSetting('currentUser', null);
        this.showLoginScreen();
        
        // Clear form
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        if (usernameInput) usernameInput.value = '';
        if (passwordInput) passwordInput.value = '';
        
        // Reset login button state
        this.resetLoginButton();
        
        this.showToast('Logout realizado com sucesso');
    }

    navigateTo(page) {
        if (!page || page === this.currentPage) return;

        this.currentPage = page;
        this.loadPage(page);

        // Close mobile menu if open
        this.closeMobileMenu();

        // Update page title
        const pageTitle = document.querySelector('.page-title');
        if (pageTitle) {
            pageTitle.textContent = this.formatPageTitle(page);
        }
    }

    formatPageTitle(page) {
        const titles = {
            dashboard: 'Dashboard',
            products: 'Produtos',
            sales: 'Vendas',
            expenses: 'Despesas',
            reports: 'Relatórios',
            users: 'Usuários',
            logs: 'Registros'
        };
        return titles[page] || page;
    }

    loadPage(page) {
        // Update navigation
        document.querySelectorAll('.nav-item, .mobile-nav-item').forEach(item => {
            item.classList.remove('active');
            if (item.dataset.page === page) {
                item.classList.add('active');
            }
        });

        // Show page
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        const pageEl = document.getElementById(`page-${page}`);
        if (pageEl) {
            pageEl.classList.add('active');
            // Add fade-in animation
            pageEl.style.animation = 'none';
            pageEl.offsetHeight;
            pageEl.style.animation = 'fadeIn 0.3s ease';
        }

        // Load page data
        this.loadPageData(page);
    }

    async loadPageData(page) {
        console.log(`[App] Loading data for page: ${page}`);
        
        try {
            switch (page) {
                case 'dashboard':
                    await this.loadDashboard();
                    break;
                case 'products':
                    await this.loadProducts();
                    break;
                case 'sales':
                    await this.loadSales();
                    break;
                case 'expenses':
                    await this.loadExpenses();
                    break;
                case 'users':
                    await this.loadUsers();
                    break;
                case 'logs':
                    await this.loadLogs();
                    break;
                case 'reports':
                    this.initReportsPage();
                    break;
            }
        } catch (error) {
            console.error(`[App] Error loading ${page}:`, error);
            this.showToast(`Erro ao carregar ${page}`, 'error');
        }
    }

    async loadDashboard() {
        console.log('[App] Loading dashboard...');
        
        const stats = await db.getStatistics();

        // Update stat cards
        const revenueEl = document.getElementById('stat-revenue');
        const expensesEl = document.getElementById('stat-expenses');
        const profitEl = document.getElementById('stat-profit');
        const salesEl = document.getElementById('stat-sales');

        if (revenueEl) revenueEl.textContent = this.formatCurrency(stats.totalRevenue);
        if (expensesEl) expensesEl.textContent = this.formatCurrency(stats.totalExpenses);
        if (profitEl) profitEl.textContent = this.formatCurrency(stats.totalProfit);
        if (salesEl) salesEl.textContent = stats.salesCount;

        // Load recent sales
        await this.renderRecentSales();

        // Initialize charts
        await this.initDashboardCharts();
    }

    async renderRecentSales() {
        const tbody = document.getElementById('recent-sales-body');
        if (!tbody) return;

        tbody.innerHTML = '';

        try {
            const sales = await db.getAllSales();
            const recentSales = sales.slice(-5).reverse();

            if (recentSales.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#6B7280;padding:2rem;">Nenhuma venda encontrada. Comece por criar uma nova venda!</td></tr>';
                return;
            }

            recentSales.forEach(sale => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>#${sale.id}</td>
                    <td>${this.escapeHtml(sale.customer || 'Consumidor')}</td>
                    <td>${sale.items?.length || 0} itens</td>
                    <td>${this.formatCurrency(sale.total)}</td>
                    <td>${this.formatDate(sale.date)}</td>
                    <td><span class="status-badge ${sale.status === 'pending' ? 'pending' : 'completed'}">${sale.status === 'pending' ? 'Pendente' : 'Concluída'}</span></td>
                `;
                tbody.appendChild(tr);
            });
        } catch (error) {
            console.error('[App] Error rendering recent sales:', error);
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#EF4444;">Erro ao carregar vendas</td></tr>';
        }
    }

    async initDashboardCharts() {
        // Destroy existing charts
        Object.values(this.charts).forEach(chart => {
            if (chart && chart.destroy) chart.destroy();
        });
        this.charts = {};

        try {
            const sales = await db.getAllSales();
            const expenses = await db.getAllExpenses();
            const products = await db.getAllProducts();

            // Revenue vs Expenses Chart
            const revenueCtx = document.getElementById('revenue-expenses-chart');
            if (revenueCtx && typeof Chart !== 'undefined') {
                const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
                const monthlyRevenue = new Array(12).fill(0);
                const monthlyExpenses = new Array(12).fill(0);

                sales.forEach(sale => {
                    const month = new Date(sale.date).getMonth();
                    if (month >= 0 && month < 12) {
                        monthlyRevenue[month] += sale.total || 0;
                    }
                });

                expenses.forEach(exp => {
                    const month = new Date(exp.date).getMonth();
                    if (month >= 0 && month < 12) {
                        monthlyExpenses[month] += exp.value || 0;
                    }
                });

                this.charts.revenue = new Chart(revenueCtx, {
                    type: 'bar',
                    data: {
                        labels: months,
                        datasets: [
                            {
                                label: 'Receitas',
                                data: monthlyRevenue,
                                backgroundColor: '#10B981',
                                borderRadius: 4
                            },
                            {
                                label: 'Despesas',
                                data: monthlyExpenses,
                                backgroundColor: '#EF4444',
                                borderRadius: 4
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { position: 'top' }
                        },
                        scales: {
                            y: { beginAtZero: true }
                        }
                    }
                });
            }

            // Top Products Chart
            const topProductsCtx = document.getElementById('top-products-chart');
            if (topProductsCtx && typeof Chart !== 'undefined') {
                const productSales = {};
                sales.forEach(sale => {
                    sale.items?.forEach(item => {
                        productSales[item.name] = (productSales[item.name] || 0) + (item.quantity || 0);
                    });
                });

                const sortedProducts = Object.entries(productSales)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5);

                if (sortedProducts.length > 0) {
                    this.charts.products = new Chart(topProductsCtx, {
                        type: 'doughnut',
                        data: {
                            labels: sortedProducts.map(([name]) => name),
                            datasets: [{
                                data: sortedProducts.map(([, count]) => count),
                                backgroundColor: ['#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6']
                            }]
                        },
                        options: {
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: {
                                legend: { position: 'right' }
                            }
                        }
                    });
                } else {
                    // Show placeholder if no sales
                    const ctx = topProductsCtx.getContext('2d');
                    ctx.font = '14px Inter';
                    ctx.fillStyle = '#6B7280';
                    ctx.textAlign = 'center';
                    ctx.fillText('Nenhuma venda realizada', topProductsCtx.width / 2, topProductsCtx.height / 2);
                }
            }
        } catch (error) {
            console.error('[App] Error initializing charts:', error);
        }
    }

    async loadProducts() {
        console.log('[App] Loading products...');
        const tbody = document.getElementById('products-body');
        if (!tbody) return;

        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:2rem;">A carregar...</td></tr>';

        // Check if user can manage products
        const canManage = this.hasPermission(this.PERMISSIONS.MANAGE_PRODUCTS);

        try {
            const products = await db.getAllProducts();

            if (products.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="8" style="text-align:center;padding:2rem;color:#6B7280;">
                            Nenhum produto encontrado.<br>
                            ${canManage ? '<button class="btn btn-primary" style="margin-top:1rem;" onclick="app.openProductModal()">Adicionar Primeiro Produto</button>' : 'Sem permissão para adicionar produtos'}
                        </td>
                    </tr>
                `;
                return;
            }

            tbody.innerHTML = '';
            products.forEach(product => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${this.escapeHtml(product.code)}</td>
                    <td>${this.escapeHtml(product.name)}</td>
                    <td>${this.formatCategory(product.category)}</td>
                    <td>${this.formatCurrency(product.cost)}</td>
                    <td>${this.formatCurrency(product.price)}</td>
                    <td>${product.stock}</td>
                    <td>${product.margin}%</td>
                    <td>
                        ${canManage ? `
                        <div class="action-buttons">
                            <button class="action-btn edit" onclick="app.editProduct(${product.id})" title="Editar">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                                    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                                </svg>
                            </button>
                            <button class="action-btn delete" onclick="app.deleteProduct(${product.id})" title="Excluir">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <polyline points="3,6 5,6 21,6"/>
                                    <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                                </svg>
                            </button>
                        </div>
                        ` : '<span style="color:#9CA3AF;font-size:0.875rem;">Somente leitura</span>'}
                    </td>
                `;
                tbody.appendChild(tr);
            });
        } catch (error) {
            console.error('[App] Error loading products:', error);
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#EF4444;">Erro ao carregar produtos</td></tr>';
        }
    }

    openProductModal(product = null) {
        const modal = document.getElementById('product-modal');
        const title = document.getElementById('product-modal-title');
        const form = document.getElementById('product-form');

        if (!modal || !title || !form) {
            console.error('[App] Product modal elements not found');
            return;
        }

        form.reset();
        document.getElementById('product-id').value = '';

        if (product) {
            title.textContent = 'Editar Produto';
            document.getElementById('product-id').value = product.id;
            document.getElementById('product-code').value = product.code;
            document.getElementById('product-name').value = product.name;
            document.getElementById('product-category').value = product.category;
            document.getElementById('product-cost').value = product.cost;
            document.getElementById('product-price').value = product.price;
            document.getElementById('product-stock').value = product.stock;
            document.getElementById('product-description').value = product.description || '';
            this.calculateMargin();
        } else {
            title.textContent = 'Novo Produto';
        }

        this.openModal(modal);
    }

    async handleProductSubmit(e) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_PRODUCTS)) {
            return;
        }
        
        e.preventDefault();

        const id = document.getElementById('product-id').value;
        const productData = {
            code: document.getElementById('product-code').value.trim(),
            name: document.getElementById('product-name').value.trim(),
            category: document.getElementById('product-category').value,
            cost: parseFloat(document.getElementById('product-cost').value) || 0,
            price: parseFloat(document.getElementById('product-price').value) || 0,
            stock: parseInt(document.getElementById('product-stock').value) || 0,
            description: document.getElementById('product-description').value.trim()
        };

        // Validation
        if (!productData.code) {
            this.showToast('Código do produto é obrigatório', 'warning');
            return;
        }
        if (!productData.name) {
            this.showToast('Nome do produto é obrigatório', 'warning');
            return;
        }
        if (!productData.category) {
            this.showToast('Selecione uma categoria', 'warning');
            return;
        }
        if (productData.price < 0) {
            this.showToast('Preço não pode ser negativo', 'warning');
            return;
        }
        if (productData.stock < 0) {
            this.showToast('Estoque não pode ser negativo', 'warning');
            return;
        }

        try {
            if (id) {
                await db.updateProduct({ id: parseInt(id), ...productData });
                await db.addLog({ type: 'edit', module: 'products', user: this.currentUser.name, description: `Produto "${productData.name}" atualizado` });
                this.showToast('Produto atualizado com sucesso', 'success');
            } else {
                await db.addProduct(productData);
                await db.addLog({ type: 'create', module: 'products', user: this.currentUser.name, description: `Produto "${productData.name}" criado` });
                this.showToast('Produto criado com sucesso', 'success');
            }

            this.closeAllModals();
            await this.loadProducts();
        } catch (error) {
            console.error('Error saving product:', error);
            this.showToast('Erro ao salvar produto', 'error');
        }
    }

    calculateMargin() {
        const cost = parseFloat(document.getElementById('product-cost')?.value) || 0;
        const price = parseFloat(document.getElementById('product-price')?.value) || 0;
        const marginEl = document.getElementById('product-margin');
        
        if (marginEl) {
            const margin = price > 0 ? ((price - cost) / price * 100).toFixed(2) : 0;
            marginEl.textContent = `${margin}%`;
            marginEl.style.color = margin >= 0 ? '#10B981' : '#EF4444';
        }
    }

    async editProduct(id) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_PRODUCTS)) {
            return;
        }
        
        const product = await db.getProduct(id);
        if (product) {
            this.openProductModal(product);
        }
    }

    async deleteProduct(id) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_PRODUCTS)) {
            return;
        }
        
        const product = await db.getProduct(id);
        if (!product) return;

        if (confirm(`Tem certeza que deseja excluir "${product.name}"?`)) {
            await db.deleteProduct(id);
            await db.addLog({ type: 'delete', module: 'products', user: this.currentUser.name, description: `Produto "${product.name}" excluído` });
            this.showToast('Produto excluído com sucesso', 'success');
            await this.loadProducts();
        }
    }

    // Import Products Functions
    setupProductImport() {
        const importBtn = document.getElementById('import-product-btn');
        const downloadTemplateBtn = document.getElementById('download-template-btn');
        const importFileInput = document.getElementById('import-file');
        const confirmImportBtn = document.getElementById('confirm-import-btn');

        if (importBtn) {
            importBtn.addEventListener('click', () => this.openImportProductsModal());
        }

        const exportInventoryPdfBtn = document.getElementById('export-inventory-pdf-btn');
        if (exportInventoryPdfBtn) {
            exportInventoryPdfBtn.addEventListener('click', () => this.generateInventoryPDF());
        }

        if (downloadTemplateBtn) {
            downloadTemplateBtn.addEventListener('click', () => this.downloadProductTemplate());
        }

        if (importFileInput) {
            importFileInput.addEventListener('change', (e) => this.handleFileSelect(e));
        }

        if (confirmImportBtn) {
            confirmImportBtn.addEventListener('click', () => this.confirmProductImport());
        }
    }

    openImportProductsModal() {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_PRODUCTS)) {
            return;
        }

        const modal = document.getElementById('import-products-modal');
        if (!modal) return;

        // Reset state
        document.getElementById('import-file').value = '';
        document.getElementById('import-file-info').innerHTML = '';
        document.getElementById('import-preview').style.display = 'none';
        document.getElementById('import-progress').style.display = 'none';
        document.getElementById('confirm-import-btn').disabled = true;

        this.openModal(modal);
    }

    downloadProductTemplate() {
        // Create template data
        const templateData = [
            {
                'Código': 'PRD001',
                'Nome': 'Nome do Produto',
                'Categoria': 'eletronicos',
                'Custo': 100.00,
                'Preço': 199.99,
                'Estoque': 50,
                'Descrição': 'Descrição do produto'
            },
            {
                'Código': 'PRD002',
                'Nome': 'Outro Produto',
                'Categoria': 'roupas',
                'Custo': 50.00,
                'Preço': 99.99,
                'Estoque': 100,
                'Descrição': 'Descrição do segundo produto'
            }
        ];

        // Create workbook and sheet
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(templateData);

        // Add instructions sheet
        const instructionsData = [
            { 'Instrução': 'Para importar produtos, preencha os dados abaixo mantendo os cabeçalhos' },
            { 'Instrução': '' },
            { 'Instrução': 'Categorias válidas:' },
            { 'Instrução': '- eletronicos' },
            { 'Instrução': '- roupas' },
            { 'Instrução': '- alimentos' },
            { 'Instrução': '- bebidas' },
            { 'Instrução': '- outros' },
            { 'Instrução': '' },
            { 'Instrução': 'Notas:' },
            { 'Instrução': '- Código: obrigatório e único' },
            { 'Instrução': '- Nome: obrigatório' },
            { 'Instrução': '- Custo e Preço: valores numéricos' },
            { 'Instrução': '- Estoque: número inteiro' }
        ];
        const wsInstructions = XLSX.utils.json_to_sheet(instructionsData);

        XLSX.utils.book_append_sheet(wb, ws, 'Produtos');
        XLSX.utils.book_append_sheet(wb, wsInstructions, 'Instruções');

        // Generate file name with current date
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `modelo_produtos_sgpro_${dateStr}.xlsx`;

        // Download file
        XLSX.writeFile(wb, filename);
        this.showToast('Modelo baixado com sucesso!', 'success');
    }

    handleFileSelect(event) {
        const file = event.target.files[0];
        if (!file) return;

        const fileInfo = document.getElementById('import-file-info');
        const preview = document.getElementById('import-preview');
        const confirmBtn = document.getElementById('confirm-import-btn');

        fileInfo.innerHTML = `<p style="color:#10B981;"><strong>Arquivo selecionado:</strong> ${file.name} (${this.formatFileSize(file.size)})</p>`;
        fileInfo.style.display = 'block';

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });

                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                const jsonData = XLSX.utils.sheet_to_json(firstSheet);

                if (jsonData.length === 0) {
                    fileInfo.innerHTML += '<p style="color:#EF4444;">O arquivo está vazio ou não contém dados válidos.</p>';
                    return;
                }

                // Store imported data
                this.importedProducts = this.parseProductData(jsonData);

                // Show preview
                this.showImportPreview(this.importedProducts);

                preview.style.display = 'block';
                confirmBtn.disabled = false;

            } catch (error) {
                console.error('[App] Error parsing file:', error);
                fileInfo.innerHTML += `<p style="color:#EF4444;">Erro ao ler arquivo: ${error.message}</p>`;
            }
        };
        reader.readAsArrayBuffer(file);
    }

    parseProductData(jsonData) {
        const products = [];
        const validCategories = ['eletronicos', 'roupas', 'alimentos', 'bebidas', 'outros'];

        jsonData.forEach((row, index) => {
            // Try different column name formats
            const code = row['Código'] || row['Codigo'] || row['code'] || row['CODE'] || '';
            const name = row['Nome'] || row['Name'] || row['name'] || row['NAME'] || '';
            const category = row['Categoria'] || row['Category'] || row['category'] || row['CATEGORY'] || '';
            const cost = parseFloat(row['Custo'] || row['Cost'] || row['cost'] || row['COST'] || 0);
            const price = parseFloat(row['Preço'] || row['Price'] || row['price'] || row['PRICE'] || 0);
            const stock = parseInt(row['Estoque'] || row['Stock'] || row['stock'] || row['STOCK'] || 0);
            const description = row['Descrição'] || row['Descricao'] || row['Description'] || row['description'] || row[''] || '';

            // Validate required fields
            if (code && name) {
                // Normalize category
                let normalizedCategory = category.toLowerCase().trim();
                if (!validCategories.includes(normalizedCategory)) {
                    normalizedCategory = 'outros';
                }

                products.push({
                    code: String(code).trim(),
                    name: String(name).trim(),
                    category: normalizedCategory,
                    cost: cost || 0,
                    price: price || 0,
                    stock: stock || 0,
                    description: String(description).trim(),
                    _rowIndex: index + 2 // Excel row number (1-based, plus header)
                });
            }
        });

        return products;
    }

    showImportPreview(products) {
        const countSpan = document.getElementById('import-count');
        const tbody = document.getElementById('import-preview-body');

        countSpan.textContent = products.length;
        tbody.innerHTML = '';

        // Show first 10 products
        const previewProducts = products.slice(0, 10);

        previewProducts.forEach(product => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${this.escapeHtml(product.code)}</td>
                <td>${this.escapeHtml(product.name)}</td>
                <td>${this.formatCategory(product.category)}</td>
                <td>${this.formatCurrency(product.cost)}</td>
                <td>${this.formatCurrency(product.price)}</td>
                <td>${product.stock}</td>
            `;
            tbody.appendChild(tr);
        });

        if (products.length > 10) {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td colspan="6" style="text-align:center;color:#6B7280;">... e mais ${products.length - 10} produtos</td>`;
            tbody.appendChild(tr);
        }
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    async confirmProductImport() {
        if (!this.importedProducts || this.importedProducts.length === 0) {
            this.showToast('Nenhum produto para importar', 'warning');
            return;
        }

        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_PRODUCTS)) {
            return;
        }

        const progress = document.getElementById('import-progress');
        const progressBar = document.getElementById('import-progress-bar');
        const progressText = document.getElementById('import-progress-text');
        const confirmBtn = document.getElementById('confirm-import-btn');
        const modalFooter = document.getElementById('import-modal-footer');

        progress.style.display = 'block';
        confirmBtn.disabled = true;
        modalFooter.style.opacity = '0.5';

        let successCount = 0;
        let errorCount = 0;
        const existingCodes = new Set();
        
        // Get existing product codes to check for duplicates
        const existingProducts = await db.getAllProducts();
        existingProducts.forEach(p => existingCodes.add(p.code));

        const total = this.importedProducts.length;

        for (let i = 0; i < total; i++) {
            const product = this.importedProducts[i];
            
            try {
                // Check for duplicates
                if (existingCodes.has(product.code)) {
                    // Skip duplicate or update existing
                    console.log(`[App] Skipping duplicate product: ${product.code}`);
                    errorCount++;
                } else {
                    // Add product
                    await db.addProduct({
                        code: product.code,
                        name: product.name,
                        category: product.category,
                        cost: product.cost,
                        price: product.price,
                        stock: product.stock,
                        description: product.description
                    });
                    existingCodes.add(product.code);
                    successCount++;
                }
            } catch (error) {
                console.error('[App] Error importing product:', product.code, error);
                errorCount++;
            }

            // Update progress
            const percent = Math.round(((i + 1) / total) * 100);
            progressBar.style.width = percent + '%';
            progressText.textContent = `Importando ${i + 1} de ${total}...`;
        }

        // Final update
        progressBar.style.width = '100%';
        progressText.textContent = 'Importação concluída!';

        // Log
        await db.addLog({
            type: 'import',
            module: 'products',
            user: this.currentUser.name,
            description: `Importados ${successCount} produtos (${errorCount} erros)`
        });

        // Show result
        setTimeout(async () => {
            this.closeAllModals();
            this.showToast(`Importação concluída: ${successCount} produtos importados, ${errorCount} ignorados`,
                errorCount > 0 ? 'warning' : 'success');
            await this.loadProducts();

            // Reset state
            this.importedProducts = [];
            modalFooter.style.opacity = '1';
        }, 1000);
    }

    async loadSales() {
        console.log('[App] Loading sales...');
        const tbody = document.getElementById('sales-body');
        if (!tbody) return;

        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:2rem;">A carregar...</td></tr>';

        // Check if user can manage sales
        const canManage = this.hasPermission(this.PERMISSIONS.MANAGE_SALES);
        const canCreate = this.hasAnyPermission([this.PERMISSIONS.CREATE_SALES, this.PERMISSIONS.MANAGE_SALES]);

        try {
            const sales = await db.getAllSales();

            if (sales.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="8" style="text-align:center;padding:2rem;color:#6B7280;">
                            Nenhuma venda encontrada.<br>
                            ${canCreate ? '<button class="btn btn-primary" style="margin-top:1rem;" onclick="app.openSaleModal()">Criar Primeira Venda</button>' : 'Sem permissão para criar vendas'}
                        </td>
                    </tr>
                `;
                return;
            }

            tbody.innerHTML = '';
            sales.slice().reverse().forEach(sale => {
                const profit = sale.total - (sale.cost || 0);
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>#${sale.id}</td>
                    <td>${this.escapeHtml(sale.customer || 'Consumidor')}</td>
                    <td>${sale.items?.length || 0}</td>
                    <td>${this.formatCurrency(sale.total)}</td>
                    <td>${this.formatCurrency(sale.cost || 0)}</td>
                    <td>${this.formatCurrency(profit)}</td>
                    <td>${this.formatDate(sale.date)}</td>
                    <td>
                        <div class="action-buttons">
                            <button class="action-btn view" onclick="app.viewSaleDetails(${sale.id})" title="Ver Detalhes">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                                    <circle cx="12" cy="12" r="3"/>
                                </svg>
                            </button>
                            ${canManage ? `
                            <button class="action-btn delete" onclick="app.deleteSale(${sale.id})" title="Excluir">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <polyline points="3,6 5,6 21,6"/>
                                    <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                                </svg>
                            </button>
                            ` : ''}
                        </div>
                    </td>
                `;
                tbody.appendChild(tr);
            });
        } catch (error) {
            console.error('[App] Error loading sales:', error);
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#EF4444;">Erro ao carregar vendas</td></tr>';
        }
    }

    async openSaleModal() {
        const modal = document.getElementById('sale-modal');
        const form = document.getElementById('sale-form');
        
        if (!modal || !form) {
            console.error('[App] Sale modal elements not found');
            return;
        }

        form.reset();
        document.getElementById('sale-customer').value = '';
        this.saleItems = [];
        this.updateSaleItemsList();
        this.updateSaleTotal();

        // Populate product select
        const select = document.getElementById('sale-product-select');
        if (select) {
            select.innerHTML = '<option value="">Selecione um produto...</option>';
            
            const products = await db.getAllProducts();
            products.forEach(product => {
                const option = document.createElement('option');
                option.value = product.id;
                option.textContent = `${product.name} - ${this.formatCurrency(product.price)} (Est: ${product.stock})`;
                option.dataset.price = product.price;
                option.dataset.name = product.name;
                select.appendChild(option);
            });
        }

        this.openModal(modal);
    }

    async addSaleItem() {
        const select = document.getElementById('sale-product-select');
        const quantityInput = document.getElementById('sale-quantity');
        
        if (!select || !quantityInput) return;

        const productId = parseInt(select.value);
        const quantity = parseInt(quantityInput.value) || 1;

        if (!productId) {
            this.showToast('Selecione um produto', 'warning');
            return;
        }

        if (quantity < 1) {
            this.showToast('Quantidade deve ser maior que 0', 'warning');
            return;
        }

        const product = await db.getProduct(productId);
        if (!product) {
            this.showToast('Produto não encontrado', 'error');
            return;
        }

        if (quantity > product.stock) {
            this.showToast(`Estoque insuficiente. Disponível: ${product.stock}`, 'warning');
            return;
        }

        const existingIndex = this.saleItems.findIndex(item => item.productId === productId);
        if (existingIndex >= 0) {
            const newQty = this.saleItems[existingIndex].quantity + quantity;
            if (newQty > product.stock) {
                this.showToast(`Estoque insuficiente. Disponível: ${product.stock}`, 'warning');
                return;
            }
            this.saleItems[existingIndex].quantity = newQty;
        } else {
            this.saleItems.push({
                productId,
                name: product.name,
                price: product.price,
                quantity
            });
        }

        this.updateSaleItemsList();
        this.updateSaleTotal();
        
        // Reset select and quantity
        select.value = '';
        quantityInput.value = 1;
    }

    updateSaleItemsList() {
        const list = document.getElementById('sale-items-list');
        if (!list) return;

        list.innerHTML = '';

        if (this.saleItems.length === 0) {
            list.innerHTML = '<p style="text-align:center;color:#6B7280;padding:1rem;">Nenhum produto adicionado</p>';
            return;
        }

        this.saleItems.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'sale-item';
            div.innerHTML = `
                <div class="sale-item-info">
                    <span class="sale-item-name">${this.escapeHtml(item.name)}</span>
                    <span class="sale-item-qty">${item.quantity}x ${this.formatCurrency(item.price)}</span>
                </div>
                <div style="display:flex;align-items:center;gap:0.5rem;">
                    <span class="sale-item-price">${this.formatCurrency(item.price * item.quantity)}</span>
                    <button type="button" class="sale-item-remove" onclick="app.removeSaleItem(${index})">&times;</button>
                </div>
            `;
            list.appendChild(div);
        });
    }

    updateSaleTotal() {
        const total = this.saleItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        const totalEl = document.getElementById('sale-total-amount');
        if (totalEl) {
            totalEl.textContent = this.formatCurrency(total);
        }
    }

    removeSaleItem(index) {
        if (index >= 0 && index < this.saleItems.length) {
            this.saleItems.splice(index, 1);
            this.updateSaleItemsList();
            this.updateSaleTotal();
        }
    }

    async handleSaleSubmit(e) {
        // Check permission (either create_sales for operators or manage_sales for managers/admins)
        if (!this.hasAnyPermission([this.PERMISSIONS.CREATE_SALES, this.PERMISSIONS.MANAGE_SALES])) {
            this.showToast('Sem permissão para criar vendas', 'warning');
            return;
        }
        
        e.preventDefault();

        if (this.saleItems.length === 0) {
            this.showToast('Adicione pelo menos um produto', 'warning');
            return;
        }

        const customer = document.getElementById('sale-customer')?.value || 'Consumidor';
        const total = this.saleItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        const cost = this.saleItems.reduce((sum, item) => sum + (item.price * 0.6 * item.quantity), 0);

        const saleData = {
            customer,
            items: [...this.saleItems],
            total,
            cost,
            date: new Date().toISOString().split('T')[0],
            status: 'completed'
        };

        try {
            await db.addSale(saleData);
            
            // Update stock
            for (const item of this.saleItems) {
                const product = await db.getProduct(item.productId);
                if (product) {
                    await db.updateProduct({ ...product, stock: product.stock - item.quantity });
                }
            }

            // Get the sale ID from database
            const sales = await db.getAllSales();
            const lastSale = sales[sales.length - 1];
            const saleId = lastSale?.id || Date.now();

            await db.addLog({ type: 'create', module: 'sales', user: this.currentUser.name, description: `Venda #${saleId} realizada para ${customer} - ${this.formatCurrency(total)}` });

            // Store sale data for invoice
            this.lastSaleData = {
                id: saleId,
                customer,
                items: [...this.saleItems],
                total,
                cost,
                date: new Date(),
                operator: this.currentUser.name
            };

            this.closeAllModals();
            this.showInvoiceModal(this.lastSaleData);
            await this.loadSales();
            await this.renderRecentSales();
        } catch (error) {
            console.error('Error creating sale:', error);
            this.showToast('Erro ao realizar venda', 'error');
        }
    }

    async viewSaleDetails(id) {
        const sale = await db.getSale(id);
        if (!sale) return;

        const content = document.getElementById('sale-details-content');
        if (!content) return;

        const profit = sale.total - (sale.cost || 0);

        content.innerHTML = `
            <div class="sale-details">
                <div class="detail-row">
                    <strong>ID:</strong> <span>#${sale.id}</span>
                </div>
                <div class="detail-row">
                    <strong>Cliente:</strong> <span>${this.escapeHtml(sale.customer || 'Consumidor')}</span>
                </div>
                <div class="detail-row">
                    <strong>Data:</strong> <span>${this.formatDate(sale.date)}</span>
                </div>
                <div class="detail-row">
                    <strong>Status:</strong> <span class="status-badge ${sale.status === 'pending' ? 'pending' : 'completed'}">${sale.status === 'pending' ? 'Pendente' : 'Concluída'}</span>
                </div>
                <hr style="margin:1rem 0;border:none;border-top:1px solid var(--border-color);">
                <h4 style="margin-bottom:0.5rem;">Itens:</h4>
                ${sale.items?.map(item => `
                    <div class="detail-row" style="justify-content:space-between;padding:0.25rem 0;">
                        <span>${this.escapeHtml(item.name)} (${item.quantity}x)</span>
                        <span>${this.formatCurrency(item.price * item.quantity)}</span>
                    </div>
                `).join('') || '<p style="color:#6B7280;">Nenhum item</p>'}
                <hr style="margin:1rem 0;border:none;border-top:1px solid var(--border-color);">
                <div class="detail-row" style="justify-content:space-between;font-size:1rem;font-weight:600;">
                    <span>Total:</span>
                    <span>${this.formatCurrency(sale.total)}</span>
                </div>
                <div class="detail-row" style="justify-content:space-between;font-size:0.875rem;color:#6B7280;">
                    <span>Custo:</span>
                    <span>${this.formatCurrency(sale.cost || 0)}</span>
                </div>
                <div class="detail-row" style="justify-content:space-between;font-size:0.875rem;color:#10B981;font-weight:600;">
                    <span>Lucro:</span>
                    <span>${this.formatCurrency(profit)}</span>
                </div>
            </div>
        `;

        this.openModal(document.getElementById('sale-details-modal'));
    }

    async deleteSale(id) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_SALES)) {
            return;
        }
        
        if (confirm('Tem certeza que deseja excluir esta venda?')) {
            await db.deleteSale(id);
            await db.addLog({ type: 'delete', module: 'sales', user: this.currentUser.name, description: `Venda #${id} excluída` });
            this.showToast('Venda excluída com sucesso', 'success');
            await this.loadSales();
            await this.renderRecentSales();
        }
    }

    async loadExpenses() {
        console.log('[App] Loading expenses...');
        const tbody = document.getElementById('expenses-body');
        if (!tbody) return;

        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:2rem;">A carregar...</td></tr>';

        // Check if user can manage expenses
        const canManage = this.hasPermission(this.PERMISSIONS.MANAGE_EXPENSES);

        try {
            const expenses = await db.getAllExpenses();

            if (expenses.length === 0) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="6" style="text-align:center;padding:2rem;color:#6B7280;">
                            Nenhuma despesa encontrada.<br>
                            ${canManage ? '<button class="btn btn-primary" style="margin-top:1rem;" onclick="app.openExpenseModal()">Adicionar Despesa</button>' : 'Sem permissão para adicionar despesas'}
                        </td>
                    </tr>
                `;
                return;
            }

            tbody.innerHTML = '';
            expenses.slice().reverse().forEach(expense => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>#${expense.id}</td>
                    <td>${this.escapeHtml(expense.description)}</td>
                    <td>${this.formatCategory(expense.category)}</td>
                    <td>${this.formatCurrency(expense.value)}</td>
                    <td>${this.formatDate(expense.date)}</td>
                    <td>
                        ${canManage ? `
                        <div class="action-buttons">
                            <button class="action-btn edit" onclick="app.editExpense(${expense.id})" title="Editar">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                                    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                                </svg>
                            </button>
                            <button class="action-btn delete" onclick="app.deleteExpense(${expense.id})" title="Excluir">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <polyline points="3,6 5,6 21,6"/>
                                    <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                                </svg>
                            </button>
                        </div>
                        ` : '<span style="color:#9CA3AF;font-size:0.875rem;">Somente leitura</span>'}
                    </td>
                `;
                tbody.appendChild(tr);
            });
        } catch (error) {
            console.error('[App] Error loading expenses:', error);
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#EF4444;">Erro ao carregar despesas</td></tr>';
        }
    }

    openExpenseModal(expense = null) {
        const modal = document.getElementById('expense-modal');
        const title = document.getElementById('expense-modal-title');
        const form = document.getElementById('expense-form');

        if (!modal || !title || !form) {
            console.error('[App] Expense modal elements not found');
            return;
        }

        form.reset();
        document.getElementById('expense-id').value = '';
        document.getElementById('expense-date').value = new Date().toISOString().split('T')[0];

        if (expense) {
            title.textContent = 'Editar Despesa';
            document.getElementById('expense-id').value = expense.id;
            document.getElementById('expense-description').value = expense.description;
            document.getElementById('expense-category').value = expense.category;
            document.getElementById('expense-value').value = expense.value;
            document.getElementById('expense-date').value = expense.date;
            document.getElementById('expense-notes').value = expense.notes || '';
        } else {
            title.textContent = 'Nova Despesa';
        }

        this.openModal(modal);
    }

    async handleExpenseSubmit(e) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_EXPENSES)) {
            return;
        }
        
        e.preventDefault();

        const id = document.getElementById('expense-id').value;
        const expenseData = {
            description: document.getElementById('expense-description').value.trim(),
            category: document.getElementById('expense-category').value,
            value: parseFloat(document.getElementById('expense-value').value) || 0,
            date: document.getElementById('expense-date').value,
            notes: document.getElementById('expense-notes').value.trim()
        };

        // Validation
        if (!expenseData.description) {
            this.showToast('Descrição é obrigatória', 'warning');
            return;
        }
        if (!expenseData.category) {
            this.showToast('Selecione uma categoria', 'warning');
            return;
        }
        if (expenseData.value <= 0) {
            this.showToast('Valor deve ser maior que 0', 'warning');
            return;
        }

        try {
            if (id) {
                await db.updateExpense({ id: parseInt(id), ...expenseData });
                await db.addLog({ type: 'edit', module: 'expenses', user: this.currentUser.name, description: `Despesa "${expenseData.description}" atualizada` });
                this.showToast('Despesa atualizada com sucesso', 'success');
            } else {
                await db.addExpense(expenseData);
                await db.addLog({ type: 'create', module: 'expenses', user: this.currentUser.name, description: `Despesa "${expenseData.description}" criada - ${this.formatCurrency(expenseData.value)}` });
                this.showToast('Despesa criada com sucesso', 'success');
            }

            this.closeAllModals();
            await this.loadExpenses();
        } catch (error) {
            console.error('Error saving expense:', error);
            this.showToast('Erro ao salvar despesa', 'error');
        }
    }

    async editExpense(id) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_EXPENSES)) {
            return;
        }
        
        const expense = await db.getExpense(id);
        if (expense) {
            this.openExpenseModal(expense);
        }
    }

    async deleteExpense(id) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_EXPENSES)) {
            return;
        }
        
        const expense = await db.getExpense(id);
        if (!expense) return;

        if (confirm(`Tem certeza que deseja excluir "${expense.description}"?`)) {
            await db.deleteExpense(id);
            await db.addLog({ type: 'delete', module: 'expenses', user: this.currentUser.name, description: `Despesa "${expense.description}" excluída` });
            this.showToast('Despesa excluída com sucesso', 'success');
            await this.loadExpenses();
        }
    }

    async loadUsers() {
        console.log('[App] Loading users...');
        const tbody = document.getElementById('users-body');
        if (!tbody) return;

        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:2rem;">A carregar...</td></tr>';

        // Check if user can manage users
        const canManage = this.hasPermission(this.PERMISSIONS.MANAGE_USERS);

        try {
            const users = await db.getAllUsers();

            if (users.length === 0) {
                tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#6B7280;">Nenhum usuário encontrado</td></tr>';
                return;
            }

            tbody.innerHTML = '';
            users.forEach(user => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${this.escapeHtml(user.username)}</td>
                    <td>${this.escapeHtml(user.name)}</td>
                    <td>${this.escapeHtml(user.email)}</td>
                    <td>${this.formatProfile(user.profile)}</td>
                    <td>${user.lastLogin ? this.formatDate(user.lastLogin) : 'Nunca'}</td>
                    <td><span class="status-badge ${user.status}">${user.status === 'active' ? 'Ativo' : 'Inativo'}</span></td>
                    <td>${this.getSubscriptionStatus(user)}</td>
                    <td>
                        ${canManage ? `
                        <div class="action-buttons">
                            <button class="action-btn edit" onclick="app.editUser(${user.id})" title="Editar">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                                    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
                                </svg>
                            </button>
                            ${user.username !== 'admin' ? `
                            <button class="action-btn subscription" onclick="app.openSubscriptionModal(${user.id})" title="Gerenciar Assinatura">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                                    <path d="M7 11V7a5 5 0 0110 0v4"/>
                                </svg>
                            </button>
                            <button class="action-btn delete" onclick="app.deleteUser(${user.id})" title="Excluir">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                    <polyline points="3,6 5,6 21,6"/>
                                    <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                                </svg>
                            </button>
                            ` : ''}
                        </div>
                        ` : '<span style="color:#9CA3AF;font-size:0.875rem;">Somente leitura</span>'}
                    </td>
                `;
                tbody.appendChild(tr);
            });
        } catch (error) {
            console.error('[App] Error loading users:', error);
            tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#EF4444;">Erro ao carregar usuários</td></tr>';
        }
    }

    getSubscriptionStatus(user) {
        if (!user.subscription || !user.subscription.enabled) {
            return '<span class="user-subscription-status"><span class="status-dot disabled"></span>Sem límite</span>';
        }
        
        const now = Date.now();
        const endDate = user.subscription.endDate || 0;
        const daysRemaining = Math.floor((endDate - now) / (24 * 60 * 60 * 1000));
        
        if (daysRemaining < 0) {
            return '<span class="user-subscription-status"><span class="status-dot expired"></span>Expirada</span>';
        } else if (daysRemaining <= 7) {
            return '<span class="user-subscription-status"><span class="status-dot warning"></span>' + daysRemaining + ' dias</span>';
        } else {
            return '<span class="user-subscription-status"><span class="status-dot active"></span>' + daysRemaining + ' dias</span>';
        }
    }

    openUserModal(user = null) {
        const modal = document.getElementById('user-modal');
        const title = document.getElementById('user-modal-title');
        const form = document.getElementById('user-form');

        if (!modal || !title || !form) {
            console.error('[App] User modal elements not found');
            return;
        }

        form.reset();
        document.getElementById('user-id').value = '';
        
        const passwordHint = document.getElementById('password-hint');
        if (passwordHint) passwordHint.classList.remove('hidden');

        if (user) {
            title.textContent = 'Editar Usuário';
            document.getElementById('user-id').value = user.id;
            document.getElementById('user-username').value = user.username;
            document.getElementById('user-name').value = user.name;
            document.getElementById('user-email').value = user.email;
            document.getElementById('user-profile').value = user.profile;
            document.getElementById('user-password').value = '';
            if (passwordHint) passwordHint.classList.add('hidden');

            // Set permissions
            document.querySelectorAll('input[name="permission"]').forEach(cb => {
                cb.checked = user.permissions?.includes(cb.value);
            });
        } else {
            title.textContent = 'Novo Usuário';
            // Default permissions
            document.querySelectorAll('input[name="permission"]').forEach(cb => {
                cb.checked = false;
            });
        }

        this.openModal(modal);
    }

    async handleUserSubmit(e) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_USERS)) {
            return;
        }
        
        e.preventDefault();

        const id = document.getElementById('user-id').value;
        const password = document.getElementById('user-password').value;

        const permissions = [];
        document.querySelectorAll('input[name="permission"]:checked').forEach(cb => {
            permissions.push(cb.value);
        });

        const userData = {
            username: document.getElementById('user-username').value.trim(),
            name: document.getElementById('user-name').value.trim(),
            email: document.getElementById('user-email').value.trim(),
            profile: document.getElementById('user-profile').value,
            permissions,
            status: 'active'
        };

        // Validation
        if (!userData.username) {
            this.showToast('Username é obrigatório', 'warning');
            return;
        }
        if (!userData.name) {
            this.showToast('Nome é obrigatório', 'warning');
            return;
        }
        if (!userData.email) {
            this.showToast('Email é obrigatório', 'warning');
            return;
        }
        if (!userData.profile) {
            this.showToast('Selecione um perfil', 'warning');
            return;
        }
        if (permissions.length === 0) {
            this.showToast('Selecione pelo menos uma permissão', 'warning');
            return;
        }
        if (!id && !password) {
            this.showToast('Senha é obrigatória para novos usuários', 'warning');
            return;
        }

        if (password) {
            userData.password = password;
        }

        try {
            if (id) {
                await db.updateUser({ id: parseInt(id), ...userData });
                await db.addLog({ type: 'edit', module: 'users', user: this.currentUser.name, description: `Usuário "${userData.username}" atualizado` });
                this.showToast('Usuário atualizado com sucesso', 'success');
            } else {
                await db.addUser(userData);
                await db.addLog({ type: 'create', module: 'users', user: this.currentUser.name, description: `Usuário "${userData.username}" criado` });
                this.showToast('Usuário criado com sucesso', 'success');
            }

            this.closeAllModals();
            await this.loadUsers();
        } catch (error) {
            console.error('Error saving user:', error);
            this.showToast('Erro ao salvar usuário', 'error');
        }
    }

    async editUser(id) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_USERS)) {
            return;
        }
        
        const user = await db.getUser(id);
        if (user) {
            this.openUserModal(user);
        }
    }

    async deleteUser(id) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_USERS)) {
            return;
        }
        
        const user = await db.getUser(id);
        if (!user) return;

        if (user.username === 'admin') {
            this.showToast('Não é possível excluir o usuário admin', 'warning');
            return;
        }

        if (confirm(`Tem certeza que deseja excluir o usuário "${user.username}"?`)) {
            await db.deleteUser(id);
            await db.addLog({ type: 'delete', module: 'users', user: this.currentUser.name, description: `Usuário "${user.username}" excluído` });
            this.showToast('Usuário excluído com sucesso', 'success');
            await this.loadUsers();
        }
    }

    async openSubscriptionModal(userId) {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_USERS)) {
            return;
        }
        
        const user = await db.getUser(userId);
        if (!user) return;

        if (user.profile === 'administrador') {
            this.showToast('Administradores têm acesso ilimitado', 'info');
            return;
        }

        const modal = document.getElementById('subscription-modal');
        if (!modal) return;

        // Populate form
        document.getElementById('subscription-user-id').value = user.id;
        document.getElementById('subscription-username').value = user.username;
        document.getElementById('subscription-user-profile').value = this.formatProfile(user.profile);

        const sub = user.subscription || { enabled: false, startDate: Date.now(), endDate: Date.now() + (30 * 24 * 60 * 60 * 1000), gracePeriodDays: 3 };
        
        const startDateStr = sub.startDate ? new Date(sub.startDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
        const endDateStr = sub.endDate ? new Date(sub.endDate).toISOString().split('T')[0] : new Date(Date.now() + (30 * 24 * 60 * 60 * 1000)).toISOString().split('T')[0];
        
        document.getElementById('subscription-start-date').value = startDateStr;
        document.getElementById('subscription-end-date').value = endDateStr;
        document.getElementById('subscription-grace-period').value = sub.gracePeriodDays || 3;
        document.getElementById('subscription-disable').checked = !sub.enabled;

        // Update days display
        this.updateSubscriptionDaysDisplay();

        this.openModal(modal);
    }

    updateSubscriptionDaysDisplay() {
        const startDate = new Date(document.getElementById('subscription-start-date').value).getTime();
        const endDate = new Date(document.getElementById('subscription-end-date').value).getTime();
        const disabled = document.getElementById('subscription-disable').checked;

        const daysEl = document.getElementById('subscription-days-remaining');
        
        if (disabled) {
            daysEl.textContent = '∞';
            daysEl.style.color = '#10B981';
        } else if (endDate > startDate) {
            const days = Math.floor((endDate - startDate) / (24 * 60 * 60 * 1000));
            daysEl.textContent = days;
            
            if (days > 7) {
                daysEl.style.color = '#10B981';
            } else if (days > 0) {
                daysEl.style.color = '#F59E0B';
            } else {
                daysEl.style.color = '#EF4444';
            }
        } else {
            daysEl.textContent = '0';
            daysEl.style.color = '#EF4444';
        }
    }

    async handleSubscriptionSubmit(e) {
        e.preventDefault();

        const userId = parseInt(document.getElementById('subscription-user-id').value);
        const startDate = new Date(document.getElementById('subscription-start-date').value).getTime();
        const endDate = new Date(document.getElementById('subscription-end-date').value).getTime();
        const gracePeriod = parseInt(document.getElementById('subscription-grace-period').value) || 3;
        const disabled = document.getElementById('subscription-disable').checked;

        try {
            if (disabled) {
                await this.disableUserSubscription(userId);
                this.showToast('Assinatura desativada. Acesso permanente concedido.', 'success');
            } else {
                if (endDate <= startDate) {
                    this.showToast('A data de validade deve ser posterior à data de início', 'warning');
                    return;
                }

                await this.setUserSubscription(userId, {
                    startDate,
                    endDate,
                    gracePeriodDays: gracePeriod
                });
                this.showToast('Assinatura atualizada com sucesso', 'success');
            }

            this.closeAllModals();
            await this.loadUsers();
        } catch (error) {
            console.error('[App] Subscription error:', error);
            this.showToast('Erro ao atualizar assinatura', 'error');
        }
    }

    async loadLogs() {
        console.log('[App] Loading logs...');
        const tbody = document.getElementById('logs-body');
        if (!tbody) return;

        const typeFilter = document.getElementById('log-type-filter')?.value;
        const moduleFilter = document.getElementById('log-module-filter')?.value;

        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:2rem;">A carregar...</td></tr>';

        try {
            const logs = await db.getLogsByFilter(typeFilter, moduleFilter);

            if (logs.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#6B7280;">Nenhum registro encontrado</td></tr>';
                return;
            }

            tbody.innerHTML = '';
            logs.slice().reverse().forEach(log => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${this.formatDateTime(log.timestamp)}</td>
                    <td><span class="status-badge ${log.type}">${this.formatLogType(log.type)}</span></td>
                    <td>${this.formatModule(log.module)}</td>
                    <td>${this.escapeHtml(log.user)}</td>
                    <td>${this.escapeHtml(log.description)}</td>
                `;
                tbody.appendChild(tr);
            });
        } catch (error) {
            console.error('[App] Error loading logs:', error);
            tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#EF4444;">Erro ao carregar registros</td></tr>';
        }
    }

    async clearLogs() {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_SETTINGS)) {
            return;
        }
        
        if (confirm('Tem certeza que deseja limpar todos os registros?')) {
            await db.clear('logs');
            await db.addLog({ type: 'system', module: 'system', user: this.currentUser.name, description: 'Logs limpos' });
            this.showToast('Registros limpos com sucesso', 'success');
            await this.loadLogs();
        }
    }

    async exportLogs(format = 'csv') {
        // Get filtered logs
        const typeFilter = document.getElementById('log-type-filter')?.value;
        const moduleFilter = document.getElementById('log-module-filter')?.value;
        const logs = await db.getLogsByFilter(typeFilter, moduleFilter);

        if (format === 'csv') {
            // Export as CSV
            const csv = this.convertToCSV(logs.map(log => ({
                Data: log.timestamp,
                Tipo: log.type,
                Módulo: log.module,
                Usuário: log.user,
                Descrição: log.description
            })));

            this.downloadFile(csv, `sgpro-logs-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
            await db.addLog({ type: 'system', module: 'system', user: this.currentUser.name, description: 'Logs exportados em CSV' });
            this.showToast('Logs exportados em CSV com sucesso', 'success');
        } else if (format === 'pdf') {
            // Export as PDF with professional design
            try {
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF();
                const pageWidth = doc.internal.pageSize.getWidth();
                const pageHeight = doc.internal.pageSize.getHeight();
                const primaryColor = [79, 70, 229];
                const date = new Date().toLocaleDateString('pt-BR');
                const dateTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

                // === HEADER ===
                // Top accent bar
                doc.setFillColor(...primaryColor);
                doc.rect(0, 0, pageWidth, 3, 'F');

                // Company name
                doc.setFontSize(22);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(...primaryColor);
                doc.text('SG Pro', 14, 18);

                // Subtitle
                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(120, 120, 120);
                doc.text('Sistema de Gestao Professional', 14, 24);

                // Report title box
                doc.setFillColor(248, 250, 252);
                doc.roundedRect(14, 30, pageWidth - 28, 18, 2, 2, 'F');
                doc.setFontSize(14);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(30, 41, 59);
                doc.text('Registro de Alteracoes', 20, 41);

                // Meta info
                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(100, 116, 139);
                doc.text(`Gerado em: ${date} as ${dateTime}`, pageWidth - 14, 38, { align: 'right' });
                doc.text(`Total: ${logs.length} registros`, pageWidth - 14, 44, { align: 'right' });

                // Prepare data for table
                const logsData = logs.map(log => [
                    this.formatDateTime(log.timestamp),
                    this.formatLogType(log.type),
                    this.formatModule(log.module),
                    log.user,
                    log.description
                ]);

                // Create table with professional styling
                doc.autoTable({
                    startY: 54,
                    head: [['Data/Hora', 'Tipo', 'Modulo', 'Usuario', 'Descricao']],
                    body: logsData,
                    theme: 'grid',
                    headStyles: {
                        fillColor: primaryColor,
                        textColor: [255, 255, 255],
                        fontSize: 9,
                        fontStyle: 'bold',
                        halign: 'left',
                        cellPadding: 4
                    },
                    bodyStyles: {
                        fontSize: 8,
                        cellPadding: 3,
                        textColor: [51, 65, 85]
                    },
                    alternateRowStyles: {
                        fillColor: [248, 250, 252]
                    },
                    columnStyles: {
                        0: { cellWidth: 32 },
                        1: { cellWidth: 22 },
                        2: { cellWidth: 25 },
                        3: { cellWidth: 28 },
                        4: { cellWidth: 'auto' }
                    },
                    margin: { top: 54, left: 14, right: 14 },
                    didDrawPage: (data) => {
                        // Footer on each page
                        doc.setFillColor(...primaryColor);
                        doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
                        doc.setFontSize(8);
                        doc.setTextColor(255, 255, 255);
                        doc.text('SG Pro - Sistema de Gestao Professional', 14, pageHeight - 5);
                        doc.text(`Pagina ${data.pageNumber}`, pageWidth - 14, pageHeight - 5, { align: 'right' });
                    }
                });

                doc.save(`sgpro-logs-${new Date().toISOString().split('T')[0]}.pdf`);
                await db.addLog({ type: 'system', module: 'system', user: this.currentUser.name, description: 'Logs exportados em PDF' });
                this.showToast('Logs exportados em PDF com sucesso', 'success');

            } catch (error) {
                console.error('[App] PDF export error:', error);
                this.showToast('Erro ao exportar PDF: ' + error.message, 'error');
            }
        }
    }

    initReportsPage() {
        // Set default dates
        const today = new Date();
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        
        const startDateInput = document.getElementById('report-start-date');
        const endDateInput = document.getElementById('report-end-date');
        
        if (startDateInput) startDateInput.value = firstDay.toISOString().split('T')[0];
        if (endDateInput) endDateInput.value = today.toISOString().split('T')[0];
    }

    async generateReport() {
        const startDate = document.getElementById('report-start-date')?.value;
        const endDate = document.getElementById('report-end-date')?.value;
        const type = document.getElementById('report-type')?.value;
        const preview = document.getElementById('reports-preview');

        if (!preview) return;

        preview.innerHTML = '<div style="text-align:center;padding:2rem;">A gerar relatório...</div>';

        try {
            const sales = await db.getAllSales();
            const expenses = await db.getAllExpenses();
            const products = await db.getAllProducts();

            // Filter by date
            const filteredSales = sales.filter(s => {
                if (!startDate || !endDate) return true;
                return s.date >= startDate && s.date <= endDate;
            });

            const filteredExpenses = expenses.filter(e => {
                if (!startDate || !endDate) return true;
                return e.date >= startDate && e.date <= endDate;
            });

            // Calculate statistics
            const totalRevenue = filteredSales.reduce((sum, s) => sum + (s.total || 0), 0);
            const totalCost = filteredSales.reduce((sum, s) => sum + (s.cost || 0), 0);
            const totalExpenses = filteredExpenses.reduce((sum, e) => sum + (e.value || 0), 0);
            const profit = totalRevenue - totalCost - totalExpenses;
            const profitMargin = totalRevenue > 0 ? ((profit / totalRevenue) * 100).toFixed(2) : 0;

            let reportContent = `
                <div class="report-content">
                    <h3 style="margin-bottom:0.5rem;">Relatório ${this.formatReportType(type)}</h3>
                    <p class="date-range" style="color:#6B7280;margin-bottom:1.5rem;">
                        Período: ${startDate ? this.formatDate(startDate) : 'Início'} até ${endDate ? this.formatDate(endDate) : 'Hoje'}
                    </p>
                    
                    <div class="report-stats" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:1rem;margin-bottom:2rem;">
                        <div class="report-stat" style="background:#F3F4F6;padding:1rem;border-radius:8px;text-align:center;">
                            <span style="display:block;color:#6B7280;font-size:0.875rem;">Receitas</span>
                            <span style="display:block;font-size:1.5rem;font-weight:700;color:#10B981;">${this.formatCurrency(totalRevenue)}</span>
                        </div>
                        <div class="report-stat" style="background:#F3F4F6;padding:1rem;border-radius:8px;text-align:center;">
                            <span style="display:block;color:#6B7280;font-size:0.875rem;">Despesas</span>
                            <span style="display:block;font-size:1.5rem;font-weight:700;color:#EF4444;">${this.formatCurrency(totalExpenses)}</span>
                        </div>
                        <div class="report-stat" style="background:#F3F4F6;padding:1rem;border-radius:8px;text-align:center;">
                            <span style="display:block;color:#6B7280;font-size:0.875rem;">Lucro Líquido</span>
                            <span style="display:block;font-size:1.5rem;font-weight:700;color:${profit >= 0 ? '#10B981' : '#EF4444'};">${this.formatCurrency(profit)}</span>
                        </div>
                        <div class="report-stat" style="background:#F3F4F6;padding:1rem;border-radius:8px;text-align:center;">
                            <span style="display:block;color:#6B7280;font-size:0.875rem;">Margem de Lucro</span>
                            <span style="display:block;font-size:1.5rem;font-weight:700;color:#4F46E5;">${profitMargin}%</span>
                        </div>
                    </div>
                    
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;">
                        <div>
                            <h4 style="margin-bottom:0.5rem;">Total de Vendas</h4>
                            <p style="font-size:2rem;font-weight:700;">${filteredSales.length}</p>
                        </div>
                        <div>
                            <h4 style="margin-bottom:0.5rem;">Produtos Cadastrados</h4>
                            <p style="font-size:2rem;font-weight:700;">${products.length}</p>
                        </div>
                    </div>
                </div>
            `;

            preview.innerHTML = reportContent;
        } catch (error) {
            console.error('[App] Error generating report:', error);
            preview.innerHTML = '<div style="text-align:center;color:#EF4444;padding:2rem;">Erro ao gerar relatório</div>';
        }
    }

    async exportReport(format) {
        const startDate = document.getElementById('report-start-date')?.value;
        const endDate = document.getElementById('report-end-date')?.value;
        const type = document.getElementById('report-type')?.value;

        const sales = await db.getAllSales();
        const expenses = await db.getAllExpenses();

        if (format === 'csv') {
            const data = sales.map(s => ({
                ID: s.id,
                Cliente: s.customer || 'Consumidor',
                Total: s.total,
                Data: s.date,
                Status: s.status
            }));
            
            const csv = this.convertToCSV(data);
            this.downloadFile(csv, `relatorio-${type}-${new Date().toISOString().split('T')[0]}.csv`, 'text/csv');
            this.showToast('Relatório CSV exportado com sucesso', 'success');
        } else if (format === 'pdf') {
            // PDF export with professional design
            try {
                const { jsPDF } = window.jspdf;
                const doc = new jsPDF();
                const pageWidth = doc.internal.pageSize.getWidth();
                const pageHeight = doc.internal.pageSize.getHeight();
                const primaryColor = [79, 70, 229];
                const successColor = [34, 197, 94];
                const dangerColor = [239, 68, 68];
                const date = new Date().toLocaleDateString('pt-BR');
                const dateTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

                // Report titles
                const reportTitles = {
                    sales: 'Relatorio de Vendas',
                    expenses: 'Relatorio de Despesas',
                    financial: 'Relatorio Financeiro'
                };

                // === HEADER ===
                doc.setFillColor(...primaryColor);
                doc.rect(0, 0, pageWidth, 3, 'F');

                doc.setFontSize(22);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(...primaryColor);
                doc.text('SG Pro', 14, 18);

                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(120, 120, 120);
                doc.text('Sistema de Gestao Professional', 14, 24);

                // Report title box
                doc.setFillColor(248, 250, 252);
                doc.roundedRect(14, 30, pageWidth - 28, 18, 2, 2, 'F');
                doc.setFontSize(14);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(30, 41, 59);
                doc.text(reportTitles[type] || 'Relatorio', 20, 41);

                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(100, 116, 139);
                doc.text(`Gerado em: ${date} as ${dateTime}`, pageWidth - 14, 41, { align: 'right' });

                let currentY = 56;

                // Calculate totals for summary
                const totalSales = sales.reduce((sum, s) => sum + Number(s.total || 0), 0);
                const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.value || 0), 0);
                const profit = totalSales - totalExpenses;

                // Summary cards for financial report
                if (type === 'financial') {
                    const cardWidth = (pageWidth - 42) / 3;
                    
                    // Sales card
                    doc.setFillColor(240, 253, 244);
                    doc.roundedRect(14, currentY, cardWidth, 20, 2, 2, 'F');
                    doc.setFontSize(8);
                    doc.setTextColor(...successColor);
                    doc.text('TOTAL VENDAS', 18, currentY + 7);
                    doc.setFontSize(12);
                    doc.setFont('helvetica', 'bold');
                    doc.text(this.formatCurrency(totalSales), 18, currentY + 15);

                    // Expenses card
                    doc.setFillColor(254, 242, 242);
                    doc.roundedRect(14 + cardWidth + 7, currentY, cardWidth, 20, 2, 2, 'F');
                    doc.setFontSize(8);
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(...dangerColor);
                    doc.text('TOTAL DESPESAS', 18 + cardWidth + 7, currentY + 7);
                    doc.setFontSize(12);
                    doc.setFont('helvetica', 'bold');
                    doc.text(this.formatCurrency(totalExpenses), 18 + cardWidth + 7, currentY + 15);

                    // Profit card
                    const profitColor = profit >= 0 ? successColor : dangerColor;
                    doc.setFillColor(248, 250, 252);
                    doc.roundedRect(14 + (cardWidth + 7) * 2, currentY, cardWidth, 20, 2, 2, 'F');
                    doc.setFontSize(8);
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(...profitColor);
                    doc.text('LUCRO LIQUIDO', 18 + (cardWidth + 7) * 2, currentY + 7);
                    doc.setFontSize(12);
                    doc.setFont('helvetica', 'bold');
                    doc.text(this.formatCurrency(profit), 18 + (cardWidth + 7) * 2, currentY + 15);

                    currentY += 28;
                }

                // Footer function
                const addFooter = (pageNum) => {
                    doc.setFillColor(...primaryColor);
                    doc.rect(0, pageHeight - 12, pageWidth, 12, 'F');
                    doc.setFontSize(8);
                    doc.setTextColor(255, 255, 255);
                    doc.text('SG Pro - Sistema de Gestao Professional', 14, pageHeight - 5);
                    doc.text(`Pagina ${pageNum}`, pageWidth - 14, pageHeight - 5, { align: 'right' });
                };

                if (type === 'sales' || type === 'financial') {
                    // Section header
                    doc.setFontSize(11);
                    doc.setFont('helvetica', 'bold');
                    doc.setTextColor(30, 41, 59);
                    doc.text('Vendas', 14, currentY);
                    currentY += 4;

                    const salesData = sales.map(s => [
                        `#${s.id}`,
                        s.customer || 'Consumidor',
                        this.formatCurrency(s.total),
                        s.date,
                        s.status === 'completed' ? 'Concluida' : 'Pendente'
                    ]);
                    
                    doc.autoTable({
                        startY: currentY,
                        head: [['ID', 'Cliente', 'Total', 'Data', 'Status']],
                        body: salesData,
                        theme: 'grid',
                        headStyles: {
                            fillColor: successColor,
                            textColor: [255, 255, 255],
                            fontSize: 9,
                            fontStyle: 'bold',
                            cellPadding: 4
                        },
                        bodyStyles: {
                            fontSize: 9,
                            cellPadding: 3,
                            textColor: [51, 65, 85]
                        },
                        alternateRowStyles: {
                            fillColor: [248, 250, 252]
                        },
                        margin: { left: 14, right: 14 },
                        didDrawPage: (data) => addFooter(data.pageNumber)
                    });
                }
                
                if (type === 'expenses' || type === 'financial') {
                    const finalY = doc.lastAutoTable?.finalY || currentY;
                    
                    doc.setFontSize(11);
                    doc.setFont('helvetica', 'bold');
                    doc.setTextColor(30, 41, 59);
                    doc.text('Despesas', 14, finalY + 12);

                    const expensesData = expenses.map(e => [
                        `#${e.id}`,
                        e.description,
                        e.category,
                        this.formatCurrency(e.value),
                        e.date
                    ]);
                    
                    doc.autoTable({
                        startY: finalY + 16,
                        head: [['ID', 'Descricao', 'Categoria', 'Valor', 'Data']],
                        body: expensesData,
                        theme: 'grid',
                        headStyles: {
                            fillColor: dangerColor,
                            textColor: [255, 255, 255],
                            fontSize: 9,
                            fontStyle: 'bold',
                            cellPadding: 4
                        },
                        bodyStyles: {
                            fontSize: 9,
                            cellPadding: 3,
                            textColor: [51, 65, 85]
                        },
                        alternateRowStyles: {
                            fillColor: [254, 242, 242]
                        },
                        margin: { left: 14, right: 14 },
                        didDrawPage: (data) => addFooter(data.pageNumber)
                    });
                }

                // Ensure footer on all pages
                const pageCount = doc.internal.getNumberOfPages();
                for (let i = 1; i <= pageCount; i++) {
                    doc.setPage(i);
                    addFooter(i);
                }
                
                doc.save(`relatorio-${type}-${new Date().toISOString().split('T')[0]}.pdf`);
                this.showToast('Relatorio PDF exportado com sucesso', 'success');
                
            } catch (error) {
                console.error('[App] PDF export error:', error);
                this.showToast('Erro ao exportar PDF: ' + error.message, 'error');
            }
        }
    }

    async handleBackup() {
        // Check permission
        if (!this.requirePermission(this.PERMISSIONS.MANAGE_SETTINGS)) {
            return;
        }
        
        try {
            const data = {
                timestamp: new Date().toISOString(),
                version: '2.0',
                products: await db.getAllProducts(),
                sales: await db.getAllSales(),
                expenses: await db.getAllExpenses(),
                users: await db.getAllUsers(),
                logs: await db.getAllLogs()
            };

            const json = JSON.stringify(data, null, 2);
            this.downloadFile(json, `sgpro-backup-${new Date().toISOString().split('T')[0]}.json`, 'application/json');
            await db.addLog({ type: 'system', module: 'system', user: this.currentUser.name, description: 'Backup realizado' });
            this.showToast('Backup realizado com sucesso!', 'success');
        } catch (error) {
            console.error('[App] Backup error:', error);
            this.showToast('Erro ao realizar backup', 'error');
        }
    }

    // ========== BACKUP/SYNC MODAL FUNCTIONS ==========

    openBackupModal() {
        // Check if user can at least export (admin or gerente)
        if (!this.hasAnyPermission([this.PERMISSIONS.MANAGE_SETTINGS, this.PERMISSIONS.VIEW_REPORTS])) {
            this.showToast('Sem permissão para aceder ao backup', 'warning');
            return;
        }

        const modal = document.getElementById('backup-modal');
        const restoreSection = document.getElementById('restore-section');
        
        // Only admin can restore
        if (restoreSection) {
            if (this.currentUser.profile !== 'administrador') {
                restoreSection.classList.add('disabled');
            } else {
                restoreSection.classList.remove('disabled');
            }
        }

        // Reset file input and options
        const fileInput = document.getElementById('backup-file-input');
        const fileInfo = document.getElementById('backup-file-info');
        const restoreOptions = document.getElementById('restore-options');
        
        if (fileInput) fileInput.value = '';
        if (fileInfo) fileInfo.classList.add('hidden');
        if (restoreOptions) restoreOptions.classList.add('hidden');
        
        this.pendingBackupData = null;
        this.openModal(modal);
    }

    async exportFullBackup() {
        if (!this.hasAnyPermission([this.PERMISSIONS.MANAGE_SETTINGS, this.PERMISSIONS.VIEW_REPORTS])) {
            this.showToast('Sem permissão para exportar backup', 'warning');
            return;
        }

        try {
            const data = {
                backupType: 'sgpro-full-backup',
                timestamp: new Date().toISOString(),
                version: '2.0',
                exportedBy: this.currentUser.name,
                data: {
                    products: await db.getAllProducts(),
                    sales: await db.getAllSales(),
                    expenses: await db.getAllExpenses(),
                    users: await db.getAllUsers(),
                    logs: await db.getAllLogs()
                }
            };

            const json = JSON.stringify(data, null, 2);
            const filename = `sgpro-backup-${new Date().toISOString().split('T')[0]}_${Date.now()}.json`;
            this.downloadFile(json, filename, 'application/json');
            
            await db.addLog({ 
                type: 'system', 
                module: 'backup', 
                user: this.currentUser.name, 
                description: 'Backup completo exportado' 
            });
            
            this.showToast('Backup exportado com sucesso!', 'success');
        } catch (error) {
            console.error('[App] Export backup error:', error);
            this.showToast('Erro ao exportar backup', 'error');
        }
    }

    handleBackupFileSelect(event) {
        const file = event.target.files[0];
        if (!file) return;

        const fileInfo = document.getElementById('backup-file-info');
        const fileName = document.getElementById('backup-file-name');
        const fileDate = document.getElementById('backup-file-date');
        const restoreOptions = document.getElementById('restore-options');

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                
                // Validate backup file
                if (!data.backupType || data.backupType !== 'sgpro-full-backup') {
                    // Check for old backup format
                    if (!data.products && !data.data?.products) {
                        this.showToast('Ficheiro de backup inválido', 'error');
                        return;
                    }
                }

                // Store pending data
                this.pendingBackupData = data;

                // Show file info
                if (fileName) fileName.textContent = file.name;
                if (fileDate && data.timestamp) {
                    const date = new Date(data.timestamp);
                    fileDate.textContent = date.toLocaleDateString('pt-BR') + ' ' + date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                }
                
                if (fileInfo) fileInfo.classList.remove('hidden');
                if (restoreOptions) restoreOptions.classList.remove('hidden');

            } catch (error) {
                console.error('[App] Error parsing backup file:', error);
                this.showToast('Erro ao ler ficheiro de backup', 'error');
            }
        };
        reader.readAsText(file);
    }

    async restoreBackup(mode) {
        // Only admin can restore
        if (this.currentUser.profile !== 'administrador') {
            this.showToast('Apenas administradores podem restaurar backups', 'warning');
            return;
        }

        if (!this.pendingBackupData) {
            this.showToast('Nenhum ficheiro de backup selecionado', 'warning');
            return;
        }

        const confirmMsg = mode === 'replace' 
            ? 'ATENÇÃO: Isto irá APAGAR todos os dados locais e substituir pelo backup. Tem certeza?'
            : 'Isto irá adicionar os dados do backup aos dados existentes. Continuar?';

        if (!confirm(confirmMsg)) return;

        try {
            const backupData = this.pendingBackupData.data || this.pendingBackupData;
            
            if (mode === 'replace') {
                await this.restoreReplace(backupData);
            } else {
                await this.restoreMerge(backupData);
            }

            await db.addLog({ 
                type: 'system', 
                module: 'backup', 
                user: this.currentUser.name, 
                description: `Backup restaurado (modo: ${mode === 'replace' ? 'substituir' : 'juntar'})` 
            });

            this.closeAllModals();
            this.showToast('Backup restaurado com sucesso! A página será recarregada.', 'success');
            
            // Reload to apply changes
            setTimeout(() => location.reload(), 1500);

        } catch (error) {
            console.error('[App] Restore backup error:', error);
            this.showToast('Erro ao restaurar backup: ' + error.message, 'error');
        }
    }

    async restoreReplace(backupData) {
        // Clear all existing data
        await db.clearAllData();

        // Restore all data
        if (backupData.products) {
            for (const item of backupData.products) {
                await db.add('products', item);
            }
        }
        if (backupData.sales) {
            for (const item of backupData.sales) {
                await db.add('sales', item);
            }
        }
        if (backupData.expenses) {
            for (const item of backupData.expenses) {
                await db.add('expenses', item);
            }
        }
        if (backupData.users) {
            for (const item of backupData.users) {
                await db.add('users', item);
            }
        }
    }

    async restoreMerge(backupData) {
        // Merge products (by id)
        if (backupData.products) {
            const existingProducts = await db.getAllProducts();
            const existingIds = new Set(existingProducts.map(p => p.id));
            
            for (const item of backupData.products) {
                if (!existingIds.has(item.id)) {
                    // New item, add it
                    const { id, ...itemWithoutId } = item;
                    await db.addProduct(itemWithoutId);
                }
                // If exists, keep local version (don't overwrite)
            }
        }

        // Merge sales
        if (backupData.sales) {
            const existingSales = await db.getAllSales();
            const existingIds = new Set(existingSales.map(s => s.id));
            
            for (const item of backupData.sales) {
                if (!existingIds.has(item.id)) {
                    const { id, ...itemWithoutId } = item;
                    await db.addSale(itemWithoutId);
                }
            }
        }

        // Merge expenses
        if (backupData.expenses) {
            const existingExpenses = await db.getAllExpenses();
            const existingIds = new Set(existingExpenses.map(e => e.id));
            
            for (const item of backupData.expenses) {
                if (!existingIds.has(item.id)) {
                    const { id, ...itemWithoutId } = item;
                    await db.addExpense(itemWithoutId);
                }
            }
        }

        // Users are not merged to avoid conflicts - keep local users
    }

    async syncOfflineData() {
        if (!this.isOnline) return;

        const queue = await db.getSyncQueue();
        const pendingItems = queue.filter(item => !item.synced);

        if (pendingItems.length === 0) return;

        console.log(`[App] Syncing ${pendingItems.length} offline items...`);

        for (const item of pendingItems) {
            try {
                console.log(`[App] Synced item:`, item);
                await db.markSynced(item.id);
            } catch (error) {
                console.error(`[App] Error syncing item ${item.id}:`, error);
            }
        }

        await db.clearSyncedItems();
        this.showToast('Sincronização concluída!', 'success');
    }

    // Modal Functions
    openModal(modal) {
        const overlay = document.getElementById('modal-overlay');
        if (modal) {
            modal.classList.remove('hidden');
            overlay?.classList.remove('hidden');
            overlay?.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    }

    closeAllModals() {
        document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
        const overlay = document.getElementById('modal-overlay');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.classList.add('hidden');
        }
        document.body.style.overflow = '';
    }

    showSuccessModal(message) {
        const modal = document.getElementById('success-modal');
        const messageEl = document.getElementById('success-message-text');
        if (messageEl) messageEl.textContent = message;
        this.openModal(modal);
    }

    // Subscription Validation System
    validateSubscription(user) {
        // Admin bypass
        if (user.profile === 'administrador') {
            return { status: 'valid', message: 'Acesso administrativo' };
        }

        const sub = user.subscription || { enabled: false };
        
        // If subscription is not enabled, allow access
        if (!sub.enabled) {
            return { status: 'valid', message: 'Sem límite de tempo' };
        }

        const now = Date.now();
        const endDate = sub.endDate || 0;
        const gracePeriodMs = (sub.gracePeriodDays || 3) * 24 * 60 * 60 * 1000;
        const lastCheckIn = sub.lastCheckIn || 0;

        // Anti-tamper check (clock manipulation)
        if (lastCheckIn > 0 && now < lastCheckIn - 60000) {
            return { 
                status: 'blocked', 
                reason: 'tamper',
                message: 'Data do sistema alterada. Aceda ao sistema a partir de um dispositivo não modificado.'
            };
        }

        // Check expiration
        if (now > endDate) {
            const daysOverdue = Math.floor((now - endDate) / (24 * 60 * 60 * 1000));
            
            if (daysOverdue <= sub.gracePeriodDays) {
                const daysRemaining = sub.gracePeriodDays - daysOverdue;
                return { 
                    status: 'warning', 
                    daysRemaining,
                    message: `Assinatura expirada. Acesso permitido por ${daysRemaining} dia(s) restante(s).`
                };
            }
            
            return { 
                status: 'blocked', 
                reason: 'expired',
                message: 'Assinatura expirada. Contacte o administrador para renovar.'
            };
        }

        // Check if expiring soon (7 days)
        const daysUntilExpiry = Math.floor((endDate - now) / (24 * 60 * 60 * 1000));
        if (daysUntilExpiry <= 7) {
            return { 
                status: 'notice', 
                daysRemaining: daysUntilExpiry,
                message: `Assinatura expira em ${daysUntilExpiry} dia(s). Renove em breve.`
            };
        }

        return { status: 'valid', daysRemaining: daysUntilExpiry };
    }

    async updateLastCheckIn(userId) {
        const user = await db.getUser(userId);
        if (user) {
            if (!user.subscription) user.subscription = { enabled: false };
            user.subscription.lastCheckIn = Date.now();
            await db.updateUser(user);
        }
    }

    async validateAndLogin(user) {
        const validation = this.validateSubscription(user);
        
        // Update last check-in if valid or warning
        if (validation.status !== 'blocked') {
            await this.updateLastCheckIn(user.id);
        }
        
        return validation;
    }

    async setUserSubscription(userId, options) {
        const user = await db.getUser(userId);
        if (!user) {
            throw new Error('Utilizador não encontrado');
        }

        if (!user.subscription) user.subscription = { enabled: false };

        user.subscription = {
            ...user.subscription,
            enabled: true,
            startDate: options.startDate || Date.now(),
            endDate: options.endDate || (Date.now() + (30 * 24 * 60 * 60 * 1000)),
            gracePeriodDays: options.gracePeriodDays || 3,
            lastCheckIn: null // Reset on subscription change
        };

        await db.updateUser(user);
        await db.addLog({ 
            type: 'edit', 
            module: 'users', 
            user: this.currentUser?.name || 'Admin', 
            description: `Assinatura de "${user.username}" atualizada até ${new Date(options.endDate).toLocaleDateString()}` 
        });

        return user;
    }

    async disableUserSubscription(userId) {
        const user = await db.getUser(userId);
        if (!user) {
            throw new Error('Utilizador não encontrado');
        }

        if (user.subscription) {
            user.subscription.enabled = false;
        }

        await db.updateUser(user);
        await db.addLog({ 
            type: 'edit', 
            module: 'users', 
            user: this.currentUser?.name || 'Admin', 
            description: `Assinatura de "${user.username}" desativada` 
        });

        return user;
    }

    showSubscriptionLockScreen(validation) {
        const lockScreen = document.getElementById('subscription-lock-screen');
        const messageEl = document.getElementById('subscription-lock-message');
        
        if (lockScreen && messageEl) {
            messageEl.textContent = validation.message;
            lockScreen.classList.remove('hidden');
        }
    }

    hideSubscriptionLockScreen() {
        const lockScreen = document.getElementById('subscription-lock-screen');
        if (lockScreen) {
            lockScreen.classList.add('hidden');
        }
    }

    showSubscriptionBanner(validation) {
        // Remove existing banner
        const existing = document.getElementById('subscription-banner');
        if (existing) existing.remove();

        const banner = document.createElement('div');
        banner.id = 'subscription-banner';
        banner.className = `subscription-banner ${validation.status}`;
        banner.innerHTML = `
            <span>${validation.message}</span>
            <button onclick="this.parentElement.remove()">×</button>
        `;

        document.body.appendChild(banner);

        // Auto-remove after 8 seconds for warnings/notices
        if (validation.status !== 'blocked') {
            setTimeout(() => banner.remove(), 8000);
        }
    }

    // Utility Functions
    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        container.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    toggleMobileMenu() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebar-overlay');

        if (!sidebar) return;

        const isActive = sidebar.classList.toggle('active');

        // Toggle overlay
        if (overlay) {
            if (isActive) {
                overlay.classList.add('active');
            } else {
                overlay.classList.remove('active');
            }
        }

        // Prevent body scroll when menu is open
        if (isActive) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
    }

    closeMobileMenu() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebar-overlay');

        if (sidebar) {
            sidebar.classList.remove('active');
        }
        if (overlay) {
            overlay.classList.remove('active');
        }
        document.body.style.overflow = '';
    }

    formatCurrency(value) {
        return new Intl.NumberFormat('pt-AO', {
            style: 'currency',
            currency: 'AOA'
        }).format(value || 0);
    }

    formatDate(dateStr) {
        if (!dateStr) return '-';
        return new Date(dateStr).toLocaleDateString('pt-BR');
    }

    formatDateTime(dateStr) {
        if (!dateStr) return '-';
        return new Date(dateStr).toLocaleString('pt-BR');
    }

    formatCategory(category) {
        const categories = {
            eletronicos: 'Eletrônicos',
            roupas: 'Roupas',
            alimentos: 'Alimentos',
            bebidas: 'Bebidas',
            outros: 'Outros',
            aluguel: 'Aluguel',
            salarios: 'Salários',
            fornecedores: 'Fornecedores',
            utilidades: 'Utilidades',
            marketing: 'Marketing',
            manutencao: 'Manutenção'
        };
        return categories[category] || category;
    }

    formatProfile(profile) {
        const profiles = {
            administrador: 'Administrador',
            gerente: 'Gerente',
            operador: 'Operador'
        };
        return profiles[profile] || profile;
    }

    formatLogType(type) {
        const types = {
            create: 'Criação',
            edit: 'Edição',
            delete: 'Exclusão',
            login: 'Login',
            system: 'Sistema'
        };
        return types[type] || type;
    }

    formatModule(module) {
        const modules = {
            products: 'Produtos',
            sales: 'Vendas',
            expenses: 'Despesas',
            users: 'Usuários',
            logs: 'Logs',
            system: 'Sistema'
        };
        return modules[module] || module;
    }

    formatReportType(type) {
        const types = {
            financial: 'Financeiro',
            sales: 'Vendas',
            inventory: 'Estoque',
            profit: 'Lucro'
        };
        return types[type] || type;
    }

    convertToCSV(data) {
        if (!data || data.length === 0) return '';
        const headers = Object.keys(data[0]);
        const rows = data.map(row => headers.map(h => `"${(row[h] || '').toString().replace(/"/g, '""')}"`).join(','));
        return [headers.join(','), ...rows].join('\n');
    }

    downloadFile(content, filename, type) {
        try {
            // Ensure content is a string
            const stringContent = typeof content === 'string' ? content : JSON.stringify(content);
            
            const blob = new Blob([stringContent], { type });
            
            // Check if download is supported
            const a = document.createElement('a');
            
            // Use download attribute with data URL for better compatibility
            const reader = new FileReader();
            reader.onload = () => {
                a.href = reader.result;
                a.download = filename;
                a.style.display = 'none';
                document.body.appendChild(a);
                
                try {
                    a.click();
                    this.showToast(`Download iniciado: ${filename}`, 'success');
                } catch (clickError) {
                    console.error('[App] Click failed:', clickError);
                    // Fallback: open in new tab
                    window.open(reader.result, '_blank');
                    this.showToast('Download aberto em nova aba', 'info');
                }
                
                // Clean up after a delay to ensure download starts
                setTimeout(() => {
                    document.body.removeChild(a);
                }, 100);
            };
            
            reader.onerror = () => {
                console.error('[App] Error reading blob');
                this.showToast('Erro ao preparar download', 'error');
            };
            
            reader.readAsDataURL(blob);
        } catch (error) {
            console.error('[App] Download error:', error);
            this.showToast('Erro ao fazer download: ' + error.message, 'error');
        }
    }

    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // ============================================
    // Invoice Modal Functions
    // ============================================

    showInvoiceModal(saleData) {
        const modal = document.getElementById('invoice-modal');
        if (!modal) return;

        // Populate invoice data
        document.getElementById('invoice-number').textContent = `#${String(saleData.id).padStart(4, '0')}`;
        document.getElementById('invoice-date').textContent = saleData.date.toLocaleDateString('pt-BR');
        document.getElementById('invoice-time').textContent = saleData.date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        document.getElementById('invoice-customer').textContent = saleData.customer || 'Consumidor Final';
        document.getElementById('invoice-operator').textContent = saleData.operator || 'Admin';

        // Populate items
        const itemsList = document.getElementById('invoice-items-list');
        itemsList.innerHTML = '';
        
        saleData.items.forEach(item => {
            const itemTotal = item.price * item.quantity;
            const row = document.createElement('div');
            row.className = 'invoice-item-row';
            row.innerHTML = `
                <span class="item-name">${this.escapeHtml(item.name)}</span>
                <span class="item-qty">${item.quantity}</span>
                <span class="item-price">${this.formatCurrency(item.price)}</span>
                <span class="item-total">${this.formatCurrency(itemTotal)}</span>
            `;
            itemsList.appendChild(row);
        });

        // Populate totals
        document.getElementById('invoice-subtotal').textContent = this.formatCurrency(saleData.total);
        document.getElementById('invoice-total').textContent = this.formatCurrency(saleData.total);

        this.openModal(modal);
    }

    generateInvoicePDF() {
        if (!this.lastSaleData) {
            this.showToast('Nenhuma fatura para gerar', 'warning');
            return;
        }

        try {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: [80, 200] // Receipt size
            });

            const sale = this.lastSaleData;
            let y = 10;
            const leftMargin = 5;
            const pageWidth = 80;
            const centerX = pageWidth / 2;

            // Header
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text('SG Pro', centerX, y, { align: 'center' });
            y += 5;
            
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            doc.text('Sistema de Gest\u00e3o Professional', centerX, y, { align: 'center' });
            y += 8;

            // Divider
            doc.setLineWidth(0.1);
            doc.setLineDashPattern([1, 1], 0);
            doc.line(leftMargin, y, pageWidth - leftMargin, y);
            y += 6;

            // Invoice info
            doc.setFontSize(8);
            doc.text(`Fatura: #${String(sale.id).padStart(4, '0')}`, leftMargin, y);
            y += 4;
            doc.text(`Data: ${sale.date.toLocaleDateString('pt-BR')}`, leftMargin, y);
            y += 4;
            doc.text(`Hora: ${sale.date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`, leftMargin, y);
            y += 4;
            doc.text(`Cliente: ${sale.customer || 'Consumidor Final'}`, leftMargin, y);
            y += 4;
            doc.text(`Operador: ${sale.operator}`, leftMargin, y);
            y += 6;

            // Divider
            doc.line(leftMargin, y, pageWidth - leftMargin, y);
            y += 4;

            // Items header
            doc.setFont('helvetica', 'bold');
            doc.text('Produto', leftMargin, y);
            doc.text('Qtd', 45, y);
            doc.text('Total', pageWidth - leftMargin, y, { align: 'right' });
            y += 4;
            doc.setFont('helvetica', 'normal');

            // Items
            sale.items.forEach(item => {
                const itemName = item.name.length > 18 ? item.name.substring(0, 18) + '...' : item.name;
                const itemTotal = item.price * item.quantity;
                
                doc.text(itemName, leftMargin, y);
                doc.text(String(item.quantity), 48, y);
                doc.text(this.formatCurrencyShort(itemTotal), pageWidth - leftMargin, y, { align: 'right' });
                y += 4;
            });

            y += 2;
            // Divider
            doc.line(leftMargin, y, pageWidth - leftMargin, y);
            y += 6;

            // Total
            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            doc.text('TOTAL:', leftMargin, y);
            doc.text(this.formatCurrency(sale.total), pageWidth - leftMargin, y, { align: 'right' });
            y += 8;

            // Footer
            doc.setLineDashPattern([1, 1], 0);
            doc.line(leftMargin, y, pageWidth - leftMargin, y);
            y += 6;

            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            doc.text('Obrigado pela sua compra!', centerX, y, { align: 'center' });
            y += 4;
            doc.setFontSize(6);
            doc.text('Este documento serve como comprovativo de venda.', centerX, y, { align: 'center' });

            // Save PDF
            const filename = `fatura_${String(sale.id).padStart(4, '0')}_${sale.date.toISOString().split('T')[0]}.pdf`;
            doc.save(filename);
            
            this.showToast('Fatura PDF gerada com sucesso!', 'success');
        } catch (error) {
            console.error('[App] Error generating invoice PDF:', error);
            this.showToast('Erro ao gerar PDF: ' + error.message, 'error');
        }
    }

    formatCurrencyShort(value) {
        return new Intl.NumberFormat('pt-AO', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(value || 0);
    }

    async generateInventoryPDF() {
        try {
            const products = await db.getAllProducts();
            
            if (!products || products.length === 0) {
                this.showToast('Nenhum produto para exportar', 'warning');
                return;
            }

            const { jsPDF } = window.jspdf;
            const doc = new jsPDF({
                orientation: 'landscape',
                unit: 'mm',
                format: 'a4'
            });

            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            const margin = 14;
            const primaryColor = [79, 70, 229];
            const date = new Date().toLocaleDateString('pt-BR');
            const dateTime = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

            // Calculate totals
            let totalStockValue = 0;
            let totalCostValue = 0;
            let lowStockCount = 0;
            products.forEach(p => {
                totalStockValue += (p.price || 0) * (p.stock || 0);
                totalCostValue += (p.cost || 0) * (p.stock || 0);
                if ((p.stock || 0) <= 5) lowStockCount++;
            });

            // === HEADER ===
            doc.setFillColor(...primaryColor);
            doc.rect(0, 0, pageWidth, 3, 'F');

            doc.setFontSize(22);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(...primaryColor);
            doc.text('SG Pro', margin, 15);

            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(120, 120, 120);
            doc.text('Sistema de Gestao Professional', margin, 21);

            // Report title box
            doc.setFillColor(248, 250, 252);
            doc.roundedRect(margin, 26, pageWidth - margin * 2, 16, 2, 2, 'F');
            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(30, 41, 59);
            doc.text('Relatorio de Inventario', margin + 6, 36);

            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(100, 116, 139);
            doc.text(`Gerado em: ${date} as ${dateTime}`, pageWidth - margin, 36, { align: 'right' });

            // Summary cards
            const cardY = 48;
            const cardWidth = (pageWidth - margin * 2 - 21) / 4;
            const cardData = [
                { label: 'TOTAL PRODUTOS', value: String(products.length), color: [79, 70, 229], bg: [238, 242, 255] },
                { label: 'VALOR EM STOCK', value: this.formatCurrency(totalStockValue), color: [34, 197, 94], bg: [240, 253, 244] },
                { label: 'CUSTO STOCK', value: this.formatCurrency(totalCostValue), color: [234, 179, 8], bg: [254, 252, 232] },
                { label: 'STOCK BAIXO', value: String(lowStockCount), color: [239, 68, 68], bg: [254, 242, 242] }
            ];

            cardData.forEach((card, i) => {
                const cardX = margin + i * (cardWidth + 7);
                doc.setFillColor(...card.bg);
                doc.roundedRect(cardX, cardY, cardWidth, 18, 2, 2, 'F');
                doc.setFontSize(7);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(...card.color);
                doc.text(card.label, cardX + 4, cardY + 6);
                doc.setFontSize(11);
                doc.setFont('helvetica', 'bold');
                doc.text(card.value, cardX + 4, cardY + 14);
            });

            // Prepare table data
            const tableData = products.map(product => {
                const stockValue = (product.price || 0) * (product.stock || 0);
                const marginPct = product.cost > 0 ? ((product.price - product.cost) / product.cost * 100).toFixed(1) : '0';
                const stockStatus = product.stock <= 5 ? 'Baixo' : (product.stock <= 20 ? 'Medio' : 'Ok');
                return [
                    `#${product.id}`,
                    (product.name || '').substring(0, 35),
                    product.category || '-',
                    this.formatCurrencyShort(product.cost || 0),
                    this.formatCurrencyShort(product.price || 0),
                    String(product.stock || 0),
                    this.formatCurrencyShort(stockValue),
                    marginPct + '%',
                    stockStatus
                ];
            });

            // Footer function
            const addFooter = (pageNum) => {
                doc.setFillColor(...primaryColor);
                doc.rect(0, pageHeight - 10, pageWidth, 10, 'F');
                doc.setFontSize(8);
                doc.setTextColor(255, 255, 255);
                doc.text('SG Pro - Sistema de Gestao Professional', margin, pageHeight - 4);
                doc.text(`Pagina ${pageNum}`, pageWidth - margin, pageHeight - 4, { align: 'right' });
            };

            // Table with autoTable
            doc.autoTable({
                startY: 72,
                head: [['Cod', 'Nome do Produto', 'Categoria', 'P. Custo', 'P. Venda', 'Qtd', 'Valor Stock', 'Margem', 'Status']],
                body: tableData,
                theme: 'grid',
                headStyles: {
                    fillColor: primaryColor,
                    textColor: [255, 255, 255],
                    fontSize: 8,
                    fontStyle: 'bold',
                    cellPadding: 3,
                    halign: 'left'
                },
                bodyStyles: {
                    fontSize: 8,
                    cellPadding: 2.5,
                    textColor: [51, 65, 85]
                },
                alternateRowStyles: {
                    fillColor: [248, 250, 252]
                },
                columnStyles: {
                    0: { cellWidth: 15 },
                    1: { cellWidth: 55 },
                    2: { cellWidth: 30 },
                    3: { cellWidth: 25, halign: 'right' },
                    4: { cellWidth: 25, halign: 'right' },
                    5: { cellWidth: 15, halign: 'center' },
                    6: { cellWidth: 28, halign: 'right' },
                    7: { cellWidth: 20, halign: 'center' },
                    8: { cellWidth: 18, halign: 'center' }
                },
                margin: { left: margin, right: margin, bottom: 15 },
                didParseCell: (data) => {
                    // Color code stock status
                    if (data.section === 'body' && data.column.index === 8) {
                        if (data.cell.raw === 'Baixo') {
                            data.cell.styles.textColor = [239, 68, 68];
                            data.cell.styles.fontStyle = 'bold';
                        } else if (data.cell.raw === 'Medio') {
                            data.cell.styles.textColor = [234, 179, 8];
                        } else {
                            data.cell.styles.textColor = [34, 197, 94];
                        }
                    }
                },
                didDrawPage: (data) => addFooter(data.pageNumber)
            });

            // Ensure footer on all pages
            const pageCount = doc.internal.getNumberOfPages();
            for (let i = 1; i <= pageCount; i++) {
                doc.setPage(i);
                addFooter(i);
            }

            // Save PDF
            const filename = `inventario_${new Date().toISOString().split('T')[0]}.pdf`;
            doc.save(filename);
            
            this.showToast('Inventario exportado com sucesso!', 'success');
        } catch (error) {
            console.error('[App] Error generating inventory PDF:', error);
            this.showToast('Erro ao gerar PDF: ' + error.message, 'error');
        }
    }
}

// Initialize app when DOM is ready
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new App();
    app.init();
    // Make app globally available for onclick handlers
    window.app = app;
});
