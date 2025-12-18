/**
 * INKA CORP - Aplicación Principal
 * Maneja la navegación, carga de módulos y estado global
 */

// ==========================================
// ESTADO GLOBAL
// ==========================================
let currentUser = null;
let currentViewName = null;
const viewCache = new Map();

// ==========================================
// SISTEMA DE CACHÉ GLOBAL
// ==========================================
window.dataCache = {
    socios: [],
    creditos: [],
    lastUpdate: {
        socios: 0,
        creditos: 0
    },
    CACHE_DURATION: 5 * 60 * 1000 // 5 minutos
};

// Función para verificar si el caché es válido
window.isCacheValid = function (type) {
    const lastUpdate = window.dataCache.lastUpdate[type] || 0;
    return Date.now() - lastUpdate < window.dataCache.CACHE_DURATION;
};

// Cargar datos en segundo plano
async function refreshCacheInBackground() {
    try {
        const supabase = window.getSupabaseClient();

        // Refrescar socios
        const { data: socios } = await supabase
            .from('ic_socios')
            .select('*')
            .order('nombre', { ascending: true });

        if (socios) {
            // Cargar créditos para saber quién tiene crédito
            const { data: creditosActivos } = await supabase
                .from('ic_creditos')
                .select('id_socio')
                .in('estado_credito', ['ACTIVO', 'MOROSO']);

            const sociosConCredito = new Set(creditosActivos?.map(c => c.id_socio) || []);

            window.dataCache.socios = socios.map(s => ({
                ...s,
                tiene_credito: sociosConCredito.has(s.idsocio)
            }));
            window.dataCache.lastUpdate.socios = Date.now();
        }

        // Refrescar créditos
        const { data: creditos } = await supabase
            .from('ic_creditos')
            .select(`
                *,
                socio:ic_socios!id_socio (
                    idsocio,
                    nombre,
                    cedula,
                    whatsapp
                )
            `)
            .order('created_at', { ascending: false });

        if (creditos) {
            window.dataCache.creditos = creditos;
            window.dataCache.lastUpdate.creditos = Date.now();
        }

        console.log('✓ Caché actualizado en segundo plano');

    } catch (error) {
        console.error('Error actualizando caché:', error);
    }
}

// Iniciar actualización periódica del caché
function startCacheRefresh() {
    // Cargar datos iniciales
    refreshCacheInBackground();

    // Refrescar cada 5 minutos
    setInterval(refreshCacheInBackground, window.dataCache.CACHE_DURATION);
}

// ==========================================
// ELEMENTOS DEL DOM
// ==========================================
let sidebar, mainContent, mobileMenuToggle, logoutBtn;
let userNameDisplay, userRoleDisplay, userAvatarDisplay;
let appLoader, appLoaderText;
let loaderCount = 0;

// ==========================================
// INICIALIZACIÓN
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    initSupabase();
    await initApp();
});

async function initApp() {
    // Verificar sesión
    const { isAuthenticated, user } = await checkSession();

    if (!isAuthenticated) {
        window.location.href = 'login.html';
        return;
    }

    currentUser = user;

    // Cachear elementos del DOM
    sidebar = document.getElementById('sidebar');
    mainContent = document.getElementById('main-content');
    mobileMenuToggle = document.getElementById('mobile-menu-toggle');
    logoutBtn = document.getElementById('logout-btn');
    userNameDisplay = document.getElementById('user-name');
    userRoleDisplay = document.getElementById('user-role');
    userAvatarDisplay = document.getElementById('user-avatar');
    appLoader = document.getElementById('app-loader');
    appLoaderText = document.getElementById('app-loader-text');

    // Actualizar UI con datos del usuario
    updateUI();

    // Configurar event listeners
    setupEventListeners();

    // Iniciar caché en segundo plano
    startCacheRefresh();

    // Cargar vista inicial (dashboard)
    await loadView('dashboard');
}

function updateUI() {
    if (currentUser) {
        if (userNameDisplay) userNameDisplay.textContent = currentUser.nombre || 'Usuario';
        if (userRoleDisplay) userRoleDisplay.textContent = currentUser.rol || 'usuario';
        if (userAvatarDisplay) {
            // Mostrar iniciales del nombre
            const initials = (currentUser.nombre || 'U').split(' ')
                .map(n => n[0])
                .join('')
                .toUpperCase()
                .substring(0, 2);
            userAvatarDisplay.textContent = initials;
        }
    }

    // Aplicar visibilidad de módulos según rol
    applyModuleVisibility();
}

function applyModuleVisibility() {
    const navItems = document.querySelectorAll('.nav-item[data-module]');
    navItems.forEach(item => {
        const module = item.dataset.module;
        const requiresAdmin = item.dataset.requiresAdmin === 'true';

        // Si requiere admin y el usuario no es admin, ocultar
        if (requiresAdmin && !isAdmin()) {
            item.style.display = 'none';
        } else {
            item.style.display = '';
        }
    });
}

// ==========================================
// EVENT LISTENERS
// ==========================================
function setupEventListeners() {
    // Logout
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            await logout();
        });
    }

    // Toggle menú móvil
    const sidebarOverlay = document.getElementById('sidebar-overlay');

    if (mobileMenuToggle) {
        mobileMenuToggle.addEventListener('click', () => {
            sidebar.classList.toggle('open');
            if (sidebarOverlay) {
                sidebarOverlay.classList.toggle('active');
            }
        });
    }

    // Cerrar sidebar al hacer clic en overlay
    if (sidebarOverlay) {
        sidebarOverlay.addEventListener('click', () => {
            sidebar.classList.remove('open');
            sidebarOverlay.classList.remove('active');
        });
    }

    // Cerrar sidebar al hacer clic fuera (móvil) - fallback
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 &&
            sidebar &&
            !sidebar.contains(e.target) &&
            mobileMenuToggle &&
            !mobileMenuToggle.contains(e.target) &&
            (!sidebarOverlay || !sidebarOverlay.contains(e.target)) &&
            sidebar.classList.contains('open')) {
            sidebar.classList.remove('open');
            if (sidebarOverlay) sidebarOverlay.classList.remove('active');
        }
    });

    // Navegación
    const navItems = document.querySelectorAll('.nav-item[data-view]');
    navItems.forEach(item => {
        item.addEventListener('click', async (e) => {
            e.preventDefault();
            const view = item.dataset.view;
            await loadView(view);

            // Actualizar estado activo
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            // Cerrar menú móvil
            if (window.innerWidth <= 768 && sidebar) {
                sidebar.classList.remove('open');
                const overlay = document.getElementById('sidebar-overlay');
                if (overlay) overlay.classList.remove('active');
            }
        });
    });

    // Theme Toggle
    setupThemeToggle();

    // Bottom Navigation (Móvil)
    setupBottomNav();
}

// ==========================================
// BOTTOM NAVIGATION (Mobile)
// ==========================================
function setupBottomNav() {
    const bottomNav = document.getElementById('mobile-bottom-nav');
    const fabMore = document.getElementById('fab-more');
    const fabMenu = document.getElementById('fab-menu');
    const fabMenuBackdrop = document.getElementById('fab-menu-backdrop');
    const fabMenuClose = document.getElementById('fab-menu-close');

    if (!bottomNav) return;

    // Bottom nav items click handler
    const bottomNavItems = bottomNav.querySelectorAll('.bottom-nav-item');
    bottomNavItems.forEach(item => {
        item.addEventListener('click', async (e) => {
            e.preventDefault();
            const view = item.dataset.view;
            if (!view) return;

            await loadView(view);

            // Update active state in bottom nav
            bottomNavItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            // Also update sidebar nav for consistency
            const sidebarNavItems = document.querySelectorAll('.sidebar .nav-item[data-view]');
            sidebarNavItems.forEach(nav => {
                nav.classList.toggle('active', nav.dataset.view === view);
            });
        });
    });

    // FAB button toggle
    if (fabMore && fabMenu && fabMenuBackdrop) {
        const toggleFabMenu = (open) => {
            fabMore.classList.toggle('open', open);
            fabMenu.classList.toggle('open', open);
            fabMenuBackdrop.classList.toggle('open', open);
        };

        fabMore.addEventListener('click', (e) => {
            e.preventDefault();
            const isOpen = fabMenu.classList.contains('open');
            toggleFabMenu(!isOpen);
        });

        // Close on backdrop click
        fabMenuBackdrop.addEventListener('click', () => {
            toggleFabMenu(false);
        });

        // Close button
        if (fabMenuClose) {
            fabMenuClose.addEventListener('click', () => {
                toggleFabMenu(false);
            });
        }

        // FAB menu items click handler
        const fabMenuItems = fabMenu.querySelectorAll('.fab-menu-item');
        fabMenuItems.forEach(item => {
            item.addEventListener('click', async (e) => {
                e.preventDefault();
                const view = item.dataset.view;
                if (!view) return;

                // Close menu first
                toggleFabMenu(false);

                await loadView(view);

                // Update bottom nav active state (none will be active for FAB items)
                bottomNavItems.forEach(nav => nav.classList.remove('active'));

                // Update sidebar nav
                const sidebarNavItems = document.querySelectorAll('.sidebar .nav-item[data-view]');
                sidebarNavItems.forEach(nav => {
                    nav.classList.toggle('active', nav.dataset.view === view);
                });
            });
        });
    }

    // Sync bottom nav with loadView calls from other places
    window.syncBottomNav = (view) => {
        if (!bottomNav) return;
        bottomNavItems.forEach(nav => {
            nav.classList.toggle('active', nav.dataset.view === view);
        });
    };
}

// ==========================================
// THEME TOGGLE (Con modo automático)
// ==========================================
function setupThemeToggle() {
    const themeToggle = document.getElementById('theme-toggle');
    const themeIcon = document.getElementById('theme-icon');
    const themeText = document.getElementById('theme-text');

    if (!themeToggle) return;

    // Obtener preferencia guardada: 'auto', 'light', o 'dark'
    const savedMode = localStorage.getItem('ic_theme_mode') || 'auto';

    // Aplicar tema inicial
    applyThemeByMode(savedMode);
    updateThemeUI(savedMode);

    // Event listener - ciclar entre: auto -> light -> dark -> auto
    themeToggle.addEventListener('click', () => {
        const currentMode = localStorage.getItem('ic_theme_mode') || 'auto';
        let newMode;

        switch (currentMode) {
            case 'auto':
                newMode = 'light';
                break;
            case 'light':
                newMode = 'dark';
                break;
            case 'dark':
                newMode = 'auto';
                break;
            default:
                newMode = 'auto';
        }

        localStorage.setItem('ic_theme_mode', newMode);
        applyThemeByMode(newMode);
        updateThemeUI(newMode);
    });

    function updateThemeUI(mode) {
        if (themeIcon && themeText) {
            switch (mode) {
                case 'auto':
                    themeIcon.className = 'fas fa-circle-half-stroke';
                    themeText.textContent = 'Automático';
                    break;
                case 'light':
                    themeIcon.className = 'fas fa-sun';
                    themeText.textContent = 'Tema Claro';
                    break;
                case 'dark':
                    themeIcon.className = 'fas fa-moon';
                    themeText.textContent = 'Tema Oscuro';
                    break;
            }
        }
    }

    // Verificar cambio de hora cada minuto para modo automático
    setInterval(() => {
        const currentMode = localStorage.getItem('ic_theme_mode') || 'auto';
        if (currentMode === 'auto') {
            applyThemeByMode('auto');
        }
    }, 60000); // Cada minuto
}

function applyThemeByMode(mode) {
    let theme;

    if (mode === 'auto') {
        // Determinar tema según hora del día
        // Día: 6:00 AM - 18:00 PM = tema claro
        // Noche: 18:00 PM - 6:00 AM = tema oscuro
        const hour = new Date().getHours();
        theme = (hour >= 6 && hour < 18) ? 'light' : 'dark';
    } else {
        theme = mode;
    }

    applyTheme(theme);
}

function applyTheme(theme) {
    if (theme === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
}

// ==========================================
// LOADER
// ==========================================
function showAppLoader(message = 'Cargando...') {
    if (!appLoader) return;
    if (appLoaderText) appLoaderText.textContent = message;
    appLoader.classList.remove('hidden');
}

function hideAppLoader() {
    if (!appLoader) return;
    appLoader.classList.add('hidden');
}

function beginLoading(message = 'Cargando...') {
    loaderCount += 1;
    showAppLoader(message);
}

function endLoading() {
    loaderCount = Math.max(0, loaderCount - 1);
    if (loaderCount === 0) hideAppLoader();
}

async function withLoader(message, fn) {
    beginLoading(message);
    try {
        return await fn();
    } finally {
        endLoading();
    }
}

// ==========================================
// CARGA DE VISTAS
// ==========================================
async function loadView(viewName) {
    try {
        // Si es la misma vista, no recargar
        if (currentViewName === viewName) return;

        beginLoading('Cargando módulo...');

        // Cargar HTML de la vista
        const response = await fetch(`views/${viewName}.html`);
        if (!response.ok) throw new Error(`Vista "${viewName}" no encontrada`);
        const html = await response.text();

        // Insertar en el contenedor principal
        if (mainContent) {
            mainContent.innerHTML = html;
        }

        // Inicializar módulo según la vista
        switch (viewName) {
            case 'dashboard':
                initDashboardView();
                break;
            case 'socios':
                if (typeof initSociosModule === 'function') {
                    await initSociosModule();
                }
                break;
            case 'solicitud_credito':
                if (typeof initSolicitudCreditoModule === 'function') {
                    await initSolicitudCreditoModule();
                }
                break;
            case 'creditos':
                if (typeof initCreditosModule === 'function') {
                    await initCreditosModule();
                }
                break;
            case 'ahorros':
                if (typeof initAhorrosModule === 'function') {
                    await initAhorrosModule();
                }
                break;
        }

        currentViewName = viewName;
        endLoading();

    } catch (error) {
        endLoading();
        console.error('Error loading view:', error);
        if (mainContent) {
            mainContent.innerHTML = `
                <div class="content-wrapper">
                    <div class="error-container" style="text-align: center; padding: 3rem;">
                        <i class="fas fa-exclamation-triangle" style="font-size: 3rem; color: var(--error); margin-bottom: 1rem;"></i>
                        <h2 style="color: var(--white); margin-bottom: 0.5rem;">Error al cargar el módulo</h2>
                        <p style="color: var(--gray-400);">${error.message}</p>
                        <button class="btn btn-primary mt-4" onclick="loadView('dashboard')">
                            <i class="fas fa-home"></i> Volver al inicio
                        </button>
                    </div>
                </div>
            `;
        }
    }
}

// ==========================================
// DASHBOARD VIEW
// ==========================================
function initDashboardView() {
    console.log('Inicializando Dashboard...');

    // Event listeners para las cards de módulos
    const moduleCards = document.querySelectorAll('.module-card[data-view]');
    moduleCards.forEach(card => {
        card.addEventListener('click', async () => {
            const view = card.dataset.view;
            await loadView(view);

            // Actualizar navegación activa
            const navItems = document.querySelectorAll('.nav-item[data-view]');
            navItems.forEach(item => {
                item.classList.toggle('active', item.dataset.view === view);
            });
        });
    });

    // Actualizar saludo
    updateDashboardGreeting();

    // Cargar estadísticas
    loadDashboardStats();
}

// Actualizar saludo del dashboard
function updateDashboardGreeting() {
    const hour = new Date().getHours();
    let greeting = 'Buenos días';

    if (hour >= 12 && hour < 18) {
        greeting = 'Buenas tardes';
    } else if (hour >= 18 || hour < 6) {
        greeting = 'Buenas noches';
    }

    const userName = currentUser?.nombre?.split(' ')[0] || 'Usuario';
    const greetingEl = document.getElementById('dashboard-greeting');
    if (greetingEl) {
        greetingEl.innerHTML = `${greeting}, <span class="text-gold">${userName}</span>`;
    }
}

// Cargar estadísticas del dashboard
async function loadDashboardStats() {
    console.log('Cargando estadísticas del dashboard...');

    try {
        const supabase = window.getSupabaseClient();
        if (!supabase) {
            console.error('Supabase client no disponible');
            return;
        }

        // Cargar socios
        const { data: socios, error: errorSocios } = await supabase
            .from('ic_socios')
            .select('idsocio');

        if (errorSocios) {
            console.error('Error cargando socios:', errorSocios);
        } else {
            const totalSocios = socios?.length || 0;
            const el = document.getElementById('dash-total-socios');
            if (el) el.textContent = totalSocios;
            console.log('Total socios:', totalSocios);
        }

        // Cargar créditos
        const { data: creditos, error: errorCreditos } = await supabase
            .from('ic_creditos')
            .select('id_credito, capital, estado_credito');

        if (errorCreditos) {
            console.error('Error cargando créditos:', errorCreditos);
        } else if (creditos && creditos.length > 0) {
            console.log('Créditos cargados:', creditos.length);

            const activos = creditos.filter(c => c.estado_credito === 'ACTIVO');
            const morosos = creditos.filter(c => c.estado_credito === 'MOROSO');
            const totalActivos = activos.length + morosos.length;

            // Créditos activos
            const elActivos = document.getElementById('dash-creditos-activos');
            if (elActivos) elActivos.textContent = totalActivos;

            // Porcentaje de mora
            const porcentajeMora = totalActivos > 0
                ? Math.round((morosos.length / totalActivos) * 100)
                : 0;
            const elMora = document.getElementById('dash-porcentaje-mora');
            if (elMora) elMora.textContent = `${porcentajeMora}%`;

            // Cartera total
            const cartera = creditos
                .filter(c => c.estado_credito === 'ACTIVO' || c.estado_credito === 'MOROSO')
                .reduce((sum, c) => sum + parseFloat(c.capital || 0), 0);
            const elCartera = document.getElementById('dash-cartera-total');
            if (elCartera) elCartera.textContent = '$' + cartera.toLocaleString('es-EC', { minimumFractionDigits: 0, maximumFractionDigits: 0 });

            console.log('Stats: activos=', totalActivos, 'mora=', porcentajeMora + '%', 'cartera=', cartera);
        } else {
            // No hay créditos
            const elActivos = document.getElementById('dash-creditos-activos');
            const elMora = document.getElementById('dash-porcentaje-mora');
            const elCartera = document.getElementById('dash-cartera-total');
            if (elActivos) elActivos.textContent = '0';
            if (elMora) elMora.textContent = '0%';
            if (elCartera) elCartera.textContent = '$0';
        }

        // Cargar próximos vencimientos
        await loadProximosVencimientos();

    } catch (error) {
        console.error('Error loading dashboard stats:', error);
    }
}

// Cargar próximos vencimientos
async function loadProximosVencimientos() {
    const container = document.getElementById('proximos-vencimientos');
    if (!container) return;

    try {
        const supabase = window.getSupabaseClient();
        const en7dias = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

        const { data: cuotas } = await supabase
            .from('ic_creditos_amortizacion')
            .select(`
                *,
                credito:ic_creditos!id_credito (
                    codigo_credito,
                    socio:ic_socios!id_socio (nombre)
                )
            `)
            .in('estado_cuota', ['PENDIENTE', 'VENCIDO'])
            .lte('fecha_vencimiento', en7dias)
            .order('fecha_vencimiento', { ascending: true })
            .limit(5);

        if (!cuotas || cuotas.length === 0) {
            container.innerHTML = `
                <div class="activity-empty">
                    <i class="fas fa-calendar-check"></i>
                    <p>No hay vencimientos próximos</p>
                </div>
            `;
            return;
        }

        container.innerHTML = cuotas.map(cuota => {
            const fechaVenc = new Date(cuota.fecha_vencimiento);
            const hoyDate = new Date();
            const diasDiff = Math.ceil((fechaVenc - hoyDate) / (1000 * 60 * 60 * 24));

            let iconClass = 'warning';
            let fechaText = '';

            if (diasDiff < 0) {
                iconClass = 'danger';
                fechaText = `Vencido hace ${Math.abs(diasDiff)} días`;
            } else if (diasDiff === 0) {
                iconClass = 'danger';
                fechaText = 'Vence hoy';
            } else if (diasDiff <= 3) {
                iconClass = 'warning';
                fechaText = `Vence en ${diasDiff} días`;
            } else {
                iconClass = 'success';
                fechaText = fechaVenc.toLocaleDateString('es-EC', { day: '2-digit', month: 'short' });
            }

            return `
                <div class="activity-item">
                    <div class="activity-icon ${iconClass}">
                        <i class="fas fa-calendar-day"></i>
                    </div>
                    <div class="activity-content">
                        <div class="activity-title">${cuota.credito?.codigo_credito || 'N/A'} - Cuota #${cuota.numero_cuota}</div>
                        <div class="activity-subtitle">${cuota.credito?.socio?.nombre || 'Sin nombre'}</div>
                    </div>
                    <div class="activity-date">
                        <div style="font-weight: 600; color: var(--${iconClass === 'danger' ? 'error-light' : iconClass === 'warning' ? 'warning-light' : 'success-light'});">
                            $${parseFloat(cuota.cuota_total).toFixed(2)}
                        </div>
                        <div>${fechaText}</div>
                    </div>
                </div>
            `;
        }).join('');

    } catch (error) {
        console.error('Error loading vencimientos:', error);
        container.innerHTML = `
            <div class="activity-empty">
                <i class="fas fa-exclamation-triangle"></i>
                <p>Error al cargar vencimientos</p>
            </div>
        `;
    }
}

// ==========================================
// UTILIDADES
// ==========================================
function formatMoney(value) {
    const num = Number(value || 0);
    return num.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(dateString) {
    if (!dateString) return '-';
    const date = new Date(dateString);
    return date.toLocaleDateString('es-EC', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

function todayISODate() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function showInlineMessage(element, message, type = 'info') {
    if (!element) return;
    if (!message) {
        element.style.display = 'none';
        element.textContent = '';
        element.className = 'inline-message';
        return;
    }
    element.textContent = message;
    element.className = `inline-message ${type}`;
    element.style.display = 'block';
}

function debounce(func, wait) {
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
