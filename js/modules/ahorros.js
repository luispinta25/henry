/**
 * INKA CORP - Módulo de Ahorros Programados
 * Gestión de ahorros acumulados de los créditos
 */

// ==========================================
// ESTADO DEL MÓDULO
// ==========================================
let allAhorros = [];
let filteredAhorros = [];
let currentFilterAhorro = '';
let currentViewingAhorro = null;

// ==========================================
// INICIALIZACIÓN
// ==========================================
function initAhorrosModule() {
    loadAhorros();
    setupAhorrosEventListeners();
}

function setupAhorrosEventListeners() {
    // Búsqueda
    const searchInput = document.getElementById('search-ahorros');
    if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
            filterAhorros();
        }, 300));
    }

    // Tabs de filtro
    const filterTabs = document.querySelectorAll('.filter-tab');
    filterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            filterTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentFilterAhorro = tab.dataset.filter || '';
            filterAhorros();
        });
    });

    // Modal close handlers
    setupModalCloseHandlers('detalle-ahorro-modal');
    setupModalCloseHandlers('devolver-ahorro-modal');
}

// ==========================================
// CARGAR DATOS
// ==========================================
async function loadAhorros() {
    try {
        const supabase = window.getSupabaseClient();

        // Cargar créditos con datos de ahorro
        const { data: creditos, error } = await supabase
            .from('ic_creditos')
            .select(`
                id_credito,
                codigo_credito,
                ahorro_programado_cuota,
                ahorro_programado_total,
                cuotas_pagadas,
                plazo,
                estado_credito,
                socio:ic_socios!id_socio (
                    idsocio,
                    nombre,
                    cedula
                )
            `)
            .order('created_at', { ascending: false });

        if (error) throw error;

        // Calcular totales de ahorro por crédito
        allAhorros = creditos.map(credito => {
            const acumulado = (credito.ahorro_programado_cuota || 0) * (credito.cuotas_pagadas || 0);
            const total = credito.ahorro_programado_total || 0;
            const pendiente = total - acumulado;

            return {
                ...credito,
                ahorro_acumulado: acumulado,
                ahorro_pendiente: pendiente > 0 ? pendiente : 0
            };
        });

        filteredAhorros = [...allAhorros];

        updateAhorrosStats();
        renderAhorrosTable(filteredAhorros);

    } catch (error) {
        console.error('Error loading ahorros:', error);
        showAhorrosError('Error al cargar los ahorros');
    }
}

// ==========================================
// ESTADÍSTICAS
// ==========================================
function updateAhorrosStats() {
    let totalProgramado = 0;
    let totalAcumulado = 0;
    let totalDevuelto = 0;
    let totalPendiente = 0;

    allAhorros.forEach(ahorro => {
        totalProgramado += ahorro.ahorro_programado_total || 0;
        totalAcumulado += ahorro.ahorro_acumulado || 0;
        totalPendiente += ahorro.ahorro_pendiente || 0;

        // Si el crédito está cancelado o precancelado, el ahorro fue devuelto
        if (ahorro.estado_credito === 'CANCELADO' || ahorro.estado_credito === 'PRECANCELADO') {
            totalDevuelto += ahorro.ahorro_acumulado || 0;
            totalAcumulado -= ahorro.ahorro_acumulado || 0;
        }
    });

    document.getElementById('stat-total-programado').textContent = formatMoney(totalProgramado);
    document.getElementById('stat-total-acumulado').textContent = formatMoney(totalAcumulado);
    document.getElementById('stat-total-devuelto').textContent = formatMoney(totalDevuelto);
    document.getElementById('stat-total-pendiente').textContent = formatMoney(totalPendiente);
}

// ==========================================
// FILTRAR AHORROS
// ==========================================
function filterAhorros() {
    const searchTerm = document.getElementById('search-ahorros')?.value?.toLowerCase() || '';

    filteredAhorros = allAhorros.filter(ahorro => {
        // Filtro por estado del crédito
        if (currentFilterAhorro) {
            if (currentFilterAhorro === 'PENDIENTE' && ahorro.ahorro_pendiente <= 0) return false;
            if (currentFilterAhorro === 'ACUMULADO' && ahorro.ahorro_acumulado <= 0) return false;
            if (currentFilterAhorro === 'DEVUELTO' &&
                ahorro.estado_credito !== 'CANCELADO' && ahorro.estado_credito !== 'PRECANCELADO') return false;
        }

        // Filtro por búsqueda
        if (searchTerm) {
            const codigo = (ahorro.codigo_credito || '').toLowerCase();
            const nombre = (ahorro.socio?.nombre || '').toLowerCase();
            const cedula = (ahorro.socio?.cedula || '').toLowerCase();

            return codigo.includes(searchTerm) ||
                nombre.includes(searchTerm) ||
                cedula.includes(searchTerm);
        }

        return true;
    });

    renderAhorrosTable(filteredAhorros);
}

// ==========================================
// RENDERIZAR TABLA
// ==========================================
function renderAhorrosTable(ahorros) {
    const tbody = document.getElementById('ahorros-table-body');
    const emptyDiv = document.getElementById('ahorros-empty');

    if (!ahorros || ahorros.length === 0) {
        tbody.innerHTML = '';
        emptyDiv?.classList.remove('hidden');
        return;
    }

    emptyDiv?.classList.add('hidden');

    tbody.innerHTML = ahorros.map(ahorro => {
        const estadoBadge = getEstadoCreditoBadge(ahorro.estado_credito);

        return `
            <tr>
                <td>
                    <span class="codigo-credito">${ahorro.codigo_credito}</span>
                </td>
                <td>
                    <div class="socio-info">
                        <span class="socio-nombre">${ahorro.socio?.nombre || 'N/A'}</span>
                        <span class="socio-cedula">${ahorro.socio?.cedula || ''}</span>
                    </div>
                </td>
                <td class="text-right">${formatMoney(ahorro.ahorro_programado_cuota)}</td>
                <td class="text-right">${formatMoney(ahorro.ahorro_programado_total)}</td>
                <td class="text-right">
                    <strong style="color: #10B981;">${formatMoney(ahorro.ahorro_acumulado)}</strong>
                </td>
                <td>${estadoBadge}</td>
                <td>
                    <button class="btn-ver-ahorro" onclick="viewAhorroDetail('${ahorro.id_credito}')">
                        <i class="fas fa-eye"></i> Ver Detalle
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function getEstadoCreditoBadge(estado) {
    const badges = {
        'ACTIVO': '<span class="badge badge-activo">Activo</span>',
        'MOROSO': '<span class="badge badge-moroso">Moroso</span>',
        'CANCELADO': '<span class="badge badge-cancelado">Cancelado</span>',
        'PRECANCELADO': '<span class="badge badge-devuelto">Precancelado</span>'
    };
    return badges[estado] || `<span class="badge">${estado}</span>`;
}

// ==========================================
// VER DETALLE DE AHORRO
// ==========================================
async function viewAhorroDetail(creditoId) {
    const ahorro = allAhorros.find(a => a.id_credito === creditoId);
    if (!ahorro) {
        alert('Crédito no encontrado');
        return;
    }

    currentViewingAhorro = ahorro;

    // Llenar información
    document.getElementById('modal-ahorro-titulo').textContent = `Ahorro - ${ahorro.codigo_credito}`;
    document.getElementById('det-ahorro-codigo').textContent = ahorro.codigo_credito;
    document.getElementById('det-ahorro-socio').textContent = ahorro.socio?.nombre || '-';

    const estadoSpan = document.getElementById('det-ahorro-estado');
    estadoSpan.innerHTML = getEstadoCreditoBadge(ahorro.estado_credito);

    // Resumen
    document.getElementById('det-ahorro-total').textContent = formatMoney(ahorro.ahorro_programado_total);
    document.getElementById('det-ahorro-acumulado').textContent = formatMoney(ahorro.ahorro_acumulado);
    document.getElementById('det-ahorro-pendiente').textContent = formatMoney(ahorro.ahorro_pendiente);

    // Progreso
    const pct = ahorro.ahorro_programado_total > 0
        ? Math.round((ahorro.ahorro_acumulado / ahorro.ahorro_programado_total) * 100)
        : 0;
    document.getElementById('det-ahorro-pct').textContent = `${pct}%`;
    document.getElementById('det-ahorro-bar').style.width = `${pct}%`;

    // Cargar detalle por cuota
    await loadAhorroDetalle(creditoId);

    // Mostrar/ocultar botón de devolución
    const btnDevolver = document.getElementById('btn-devolver-ahorro');
    const canDevolver = ahorro.ahorro_acumulado > 0 &&
        (ahorro.estado_credito === 'CANCELADO' || ahorro.estado_credito === 'PRECANCELADO');
    btnDevolver.style.display = canDevolver ? 'inline-flex' : 'none';
    btnDevolver.onclick = () => openDevolucionModal();

    // Abrir modal
    const modal = document.getElementById('detalle-ahorro-modal');
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

async function loadAhorroDetalle(creditoId) {
    const tbody = document.getElementById('ahorro-detalle-body');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Cargando...</td></tr>';

    try {
        const supabase = window.getSupabaseClient();
        const { data: ahorros, error } = await supabase
            .from('ic_creditos_ahorro')
            .select('*')
            .eq('id_credito', creditoId)
            .order('numero_cuota', { ascending: true });

        if (error) throw error;

        if (!ahorros || ahorros.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center">No hay registros de ahorro</td></tr>';
            return;
        }

        tbody.innerHTML = ahorros.map(item => {
            const estadoBadge = getEstadoAhorroBadge(item.estado);
            const fechaDevolucion = item.fecha_devolucion
                ? new Date(item.fecha_devolucion).toLocaleDateString('es-EC')
                : '-';

            return `
                <tr>
                    <td class="text-center">${item.numero_cuota}</td>
                    <td class="text-right">${formatMoney(item.monto)}</td>
                    <td>${estadoBadge}</td>
                    <td class="text-center">${fechaDevolucion}</td>
                </tr>
            `;
        }).join('');

    } catch (error) {
        console.error('Error loading ahorro detail:', error);
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger">Error al cargar datos</td></tr>';
    }
}

function getEstadoAhorroBadge(estado) {
    const badges = {
        'PENDIENTE': '<span class="badge badge-pendiente">Pendiente</span>',
        'ACUMULADO': '<span class="badge badge-acumulado">Acumulado</span>',
        'DEVUELTO': '<span class="badge badge-devuelto">Devuelto</span>'
    };
    return badges[estado] || `<span class="badge">${estado}</span>`;
}

// ==========================================
// DEVOLUCIÓN DE AHORRO
// ==========================================
function openDevolucionModal() {
    if (!currentViewingAhorro) return;

    document.getElementById('devolucion-monto').textContent = formatMoney(currentViewingAhorro.ahorro_acumulado);
    document.getElementById('devolucion-socio').textContent = `Socio: ${currentViewingAhorro.socio?.nombre || '-'}`;
    document.getElementById('devolucion-observacion').value = '';

    // Configurar confirmación
    const btnConfirmar = document.getElementById('btn-confirmar-devolucion');
    btnConfirmar.onclick = () => confirmarDevolucion();

    // Abrir modal
    const modal = document.getElementById('devolver-ahorro-modal');
    modal.classList.remove('hidden');
}

async function confirmarDevolucion() {
    if (!currentViewingAhorro) return;

    const btnConfirmar = document.getElementById('btn-confirmar-devolucion');
    btnConfirmar.disabled = true;
    btnConfirmar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando...';

    try {
        const supabase = window.getSupabaseClient();
        const observacion = document.getElementById('devolucion-observacion').value;
        const fechaHoy = new Date().toISOString().split('T')[0];

        // Actualizar todos los ahorros ACUMULADOS a DEVUELTO
        const { error } = await supabase
            .from('ic_creditos_ahorro')
            .update({
                estado: 'DEVUELTO',
                fecha_devolucion: fechaHoy,
                observacion: observacion
            })
            .eq('id_credito', currentViewingAhorro.id_credito)
            .eq('estado', 'ACUMULADO');

        if (error) throw error;

        // Cerrar modales y recargar
        closeModal('devolver-ahorro-modal');
        closeModal('detalle-ahorro-modal');

        alert('✅ Ahorro devuelto exitosamente');
        await loadAhorros();

    } catch (error) {
        console.error('Error devolviendo ahorro:', error);
        alert('Error al devolver el ahorro: ' + (error.message || 'Error desconocido'));
    } finally {
        btnConfirmar.disabled = false;
        btnConfirmar.innerHTML = '<i class="fas fa-check"></i> Confirmar Devolución';
    }
}

// ==========================================
// UTILIDADES
// ==========================================
function formatMoney(amount) {
    return '$' + parseFloat(amount || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function showAhorrosError(message) {
    console.error(message);
    const tbody = document.getElementById('ahorros-table-body');
    if (tbody) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center" style="padding: 2rem; color: var(--error-light);">
                    <i class="fas fa-exclamation-triangle"></i> ${message}
                </td>
            </tr>
        `;
    }
}

// Debounce helper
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
