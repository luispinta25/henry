/**
 * INKA CORP - Módulo de Autenticación
 * Maneja login, logout y verificación de sesión
 */

// ==========================================
// FUNCIONES DE AUTENTICACIÓN
// ==========================================

/**
 * Inicia sesión con email y contraseña
 * @param {string} email - Correo electrónico
 * @param {string} password - Contraseña
 * @returns {Object} { success: boolean, error?: string, user?: Object }
 */
async function login(email, password) {
    const client = getSupabaseClient();
    if (!client) {
        return { success: false, error: 'Error de conexión. Intente más tarde.' };
    }

    try {
        // 1. Autenticar con Supabase Auth
        const { data: authData, error: authError } = await client.auth.signInWithPassword({
            email: email,
            password: password
        });

        if (authError) {
            console.error('Auth error:', authError);
            return { success: false, error: 'Credenciales incorrectas' };
        }

        // 2. Verificar en tabla ic_users
        const { data: userData, error: userError } = await client
            .from('ic_users')
            .select('*')
            .eq('correo', email)
            .single();

        if (userError || !userData) {
            // Usuario autenticado pero no está en nuestra tabla
            await client.auth.signOut();
            return { success: false, error: 'Usuario no autorizado en el sistema' };
        }

        // 3. Verificar si está activo
        if (userData.activo !== true) {
            await client.auth.signOut();
            return { success: false, error: 'Cuenta inactiva. Contacte al administrador.' };
        }

        // Éxito - guardar datos del usuario
        sessionStorage.setItem('ic_user_profile', JSON.stringify(userData));

        return { success: true, user: userData };

    } catch (error) {
        console.error('Login error:', error);
        return { success: false, error: 'Error al iniciar sesión. Intente más tarde.' };
    }
}

/**
 * Verifica si hay una sesión activa
 * @returns {Object} { isAuthenticated: boolean, user?: Object }
 */
async function checkSession() {
    const client = getSupabaseClient();
    if (!client) {
        return { isAuthenticated: false };
    }

    try {
        const { data: { session } } = await client.auth.getSession();

        if (!session) {
            return { isAuthenticated: false };
        }

        // Verificar que el usuario sigue activo en ic_users
        const { data: userData, error } = await client
            .from('ic_users')
            .select('*')
            .eq('correo', session.user.email)
            .single();

        if (error || !userData || userData.activo !== true) {
            await client.auth.signOut();
            sessionStorage.removeItem('ic_user_profile');
            return { isAuthenticated: false };
        }

        sessionStorage.setItem('ic_user_profile', JSON.stringify(userData));
        return { isAuthenticated: true, user: userData };

    } catch (error) {
        console.error('Session check error:', error);
        return { isAuthenticated: false };
    }
}

/**
 * Cierra la sesión actual
 */
async function logout() {
    const client = getSupabaseClient();
    if (client) {
        await client.auth.signOut();
    }
    sessionStorage.removeItem('ic_user_profile');
    window.location.href = 'login.html';
}

/**
 * Obtiene el perfil del usuario actual desde sessionStorage
 * @returns {Object|null} Perfil del usuario o null
 */
function getCurrentUser() {
    try {
        const stored = sessionStorage.getItem('ic_user_profile');
        return stored ? JSON.parse(stored) : null;
    } catch {
        return null;
    }
}

/**
 * Verifica si el usuario actual es administrador
 * @returns {boolean}
 */
function isAdmin() {
    const user = getCurrentUser();
    return user && (user.rol || '').toLowerCase() === 'admin';
}
