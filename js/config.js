/**
 * INKA CORP - Configuración de Supabase
 * Credenciales y cliente centralizado
 */

const SUPABASE_URL = 'https://lpsupabase.luispinta.com';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.ewogICJyb2xlIjogImFub24iLAogICJpc3MiOiAic3VwYWJhc2UiLAogICJpYXQiOiAxNzE1MDUwODAwLAogICJleHAiOiAxODcyODE3MjAwCn0.bZRDLg2HoJKCXPp_B6BD5s-qcZM6-NrKO8qtxBtFGTk';

let supabaseClient = null;

/**
 * Inicializa el cliente de Supabase
 * @returns {Object|null} Cliente de Supabase o null si no está disponible
 */
function initSupabase() {
    if (supabaseClient) return supabaseClient;
    if (typeof window.supabase !== 'undefined') {
        supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        return supabaseClient;
    }
    console.error('Supabase JS library not loaded');
    return null;
}

/**
 * Obtiene el cliente de Supabase (inicializa si es necesario)
 * @returns {Object|null} Cliente de Supabase
 */
function getSupabaseClient() {
    if (!supabaseClient) initSupabase();
    return supabaseClient;
}
