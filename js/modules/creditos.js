/**
 * INKA CORP - Módulo de Administración de Créditos
 * Gestión y monitoreo de créditos activos
 */

// ==========================================
// ESTADO DEL MÓDULO
// ==========================================
let allCreditos = [];
let filteredCreditos = [];
let currentEstadoFilterCreditos = '';
let currentViewingCredito = null;
let currentViewingCuota = null;

// ==========================================
// INICIALIZACIÓN
// ==========================================
function initCreditosModule() {
    loadCreditos();
    setupCreditosEventListeners();
}

function setupCreditosEventListeners() {
    // Búsqueda
    const searchInput = document.getElementById('search-creditos');
    if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
            filterCreditos();
        }, 300));
    }

    // Tabs de estado
    const estadoTabs = document.querySelectorAll('.estado-tab');
    estadoTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            estadoTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentEstadoFilterCreditos = tab.dataset.estado || '';
            filterCreditos();
        });
    });

    // Modal close handlers
    setupModalCloseHandlers('ver-credito-modal');
    setupModalCloseHandlers('registrar-pago-modal');
}

// ==========================================
// CARGAR DATOS
// ==========================================
async function loadCreditos() {
    try {
        // Intentar usar caché primero
        if (window.isCacheValid && window.isCacheValid('creditos') && window.dataCache.creditos.length > 0) {
            allCreditos = window.dataCache.creditos;
            filteredCreditos = [...allCreditos];
            updateEstadoCountsCreditos();
            updateStats();
            renderCreditosTable(filteredCreditos);
            console.log('✓ Créditos cargados desde caché');
            return;
        }

        const supabase = window.getSupabaseClient();

        // Cargar créditos con datos del socio
        const { data: creditos, error } = await supabase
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

        if (error) throw error;

        allCreditos = creditos || [];
        filteredCreditos = [...allCreditos];

        // Actualizar caché
        if (typeof window.dataCache !== 'undefined') {
            window.dataCache.creditos = allCreditos;
            window.dataCache.lastUpdate.creditos = Date.now();
        }

        updateEstadoCountsCreditos();
        updateStats();
        renderCreditosTable(filteredCreditos);

    } catch (error) {
        console.error('Error loading creditos:', error);
        showErrorMessage('Error al cargar los créditos');
    }
}

// ==========================================
// ESTADÍSTICAS
// ==========================================
function updateStats() {
    const activos = allCreditos.filter(c => c.estado_credito === 'ACTIVO');
    const morosos = allCreditos.filter(c => c.estado_credito === 'MOROSO');

    const carteraTotal = activos.reduce((sum, c) => sum + parseFloat(c.capital || 0), 0);
    const ahorroTotal = allCreditos.reduce((sum, c) => {
        return sum + (parseFloat(c.ahorro_programado_cuota || 0) * (c.cuotas_pagadas || 0));
    }, 0);

    document.getElementById('stat-activos').textContent = activos.length;
    document.getElementById('stat-mora').textContent = morosos.length;
    document.getElementById('stat-cartera').textContent = formatMoney(carteraTotal);
    document.getElementById('stat-ahorro').textContent = formatMoney(ahorroTotal);
}

// ==========================================
// ACTUALIZAR CONTADORES
// ==========================================
function updateEstadoCountsCreditos() {
    const counts = {
        all: allCreditos.length,
        activo: allCreditos.filter(c => c.estado_credito === 'ACTIVO').length,
        moroso: allCreditos.filter(c => c.estado_credito === 'MOROSO').length,
        cancelado: allCreditos.filter(c => c.estado_credito === 'CANCELADO').length,
        precancelado: allCreditos.filter(c => c.estado_credito === 'PRECANCELADO').length
    };

    document.getElementById('count-all').textContent = counts.all;
    document.getElementById('count-activo').textContent = counts.activo;
    document.getElementById('count-moroso').textContent = counts.moroso;
    document.getElementById('count-cancelado').textContent = counts.cancelado;
    document.getElementById('count-precancelado').textContent = counts.precancelado;
}

// ==========================================
// FILTRAR CRÉDITOS
// ==========================================
function filterCreditos() {
    const searchTerm = document.getElementById('search-creditos')?.value?.toLowerCase() || '';

    filteredCreditos = allCreditos.filter(credito => {
        // Filtro por estado
        if (currentEstadoFilterCreditos && credito.estado_credito !== currentEstadoFilterCreditos) {
            return false;
        }

        // Filtro por búsqueda
        if (searchTerm) {
            const codigo = (credito.codigo_credito || '').toLowerCase();
            const nombre = (credito.socio?.nombre || '').toLowerCase();
            const cedula = (credito.socio?.cedula || '').toLowerCase();

            return codigo.includes(searchTerm) ||
                nombre.includes(searchTerm) ||
                cedula.includes(searchTerm);
        }

        return true;
    });

    renderCreditosTable(filteredCreditos);
}

// ==========================================
// RENDERIZAR TABLA
// ==========================================
function renderCreditosTable(creditos) {
    const tbody = document.getElementById('creditos-table-body');
    const emptyDiv = document.getElementById('creditos-empty');

    if (!creditos || creditos.length === 0) {
        tbody.innerHTML = '';
        emptyDiv?.classList.remove('hidden');
        return;
    }

    emptyDiv?.classList.add('hidden');

    tbody.innerHTML = creditos.map(credito => {
        const progreso = `${credito.cuotas_pagadas || 0}/${credito.plazo}`;
        const proximoPago = getProximoPago(credito);

        return `
            <tr>
                <td>
                    <span class="codigo-credito">${credito.codigo_credito}</span>
                </td>
                <td>
                    <div class="socio-info">
                        <span class="socio-nombre">${credito.socio?.nombre || 'N/A'}</span>
                        <span class="socio-cedula">${credito.socio?.cedula || ''}</span>
                    </div>
                </td>
                <td class="text-right hide-mobile">${formatMoney(credito.capital)}</td>
                <td class="text-right hide-mobile">${formatMoney(credito.cuota_con_ahorro)}</td>
                <td class="text-center hide-mobile">${credito.plazo} meses</td>
                <td class="text-center hide-mobile">${progreso}</td>
                <td>${getEstadoBadgeCredito(credito.estado_credito)}</td>
                <td class="hide-mobile">${proximoPago}</td>
                <td>
                    <div class="action-buttons">
                        <button class="btn-icon" onclick="viewCredito('${credito.id_credito}')" title="Ver detalle">
                            <i class="fas fa-eye"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function getProximoPago(credito) {
    if (credito.estado_credito === 'CANCELADO' || credito.estado_credito === 'PRECANCELADO') {
        return '<span class="text-muted">-</span>';
    }

    // Calcular próxima fecha de pago basada en cuotas pagadas
    const fechaBase = new Date(credito.fecha_primer_pago);
    fechaBase.setMonth(fechaBase.getMonth() + (credito.cuotas_pagadas || 0));

    const hoy = new Date();
    const diasRestantes = Math.ceil((fechaBase - hoy) / (1000 * 60 * 60 * 24));

    if (diasRestantes < 0) {
        return `<span class="text-danger">Vencido (${Math.abs(diasRestantes)} días)</span>`;
    } else if (diasRestantes <= 5) {
        return `<span class="text-warning">${formatDateShort(fechaBase)}</span>`;
    }

    return formatDateShort(fechaBase);
}

function getEstadoBadgeCredito(estado) {
    const badges = {
        'ACTIVO': '<span class="badge badge-activo">Activo</span>',
        'MOROSO': '<span class="badge badge-moroso">Moroso</span>',
        'CANCELADO': '<span class="badge badge-cancelado">Cancelado</span>',
        'PRECANCELADO': '<span class="badge badge-precancelado">Precancelado</span>',
        'PENDIENTE': '<span class="badge badge-pendiente">Pendiente</span>'
    };
    return badges[estado] || `<span class="badge">${estado}</span>`;
}

// ==========================================
// VER DETALLE DE CRÉDITO
// ==========================================
async function viewCredito(creditoId) {
    const credito = allCreditos.find(c => c.id_credito === creditoId);
    if (!credito) {
        alert('Crédito no encontrado');
        return;
    }

    currentViewingCredito = credito;

    // Llenar información del modal
    document.getElementById('modal-codigo-credito').textContent = credito.codigo_credito;
    document.getElementById('det-nombre-socio').textContent = credito.socio?.nombre || '-';
    document.getElementById('det-cedula-socio').textContent = credito.socio?.cedula || '-';
    document.getElementById('det-whatsapp-socio').textContent = credito.socio?.whatsapp || '-';

    // Resumen
    document.getElementById('det-capital').textContent = formatMoney(credito.capital);
    document.getElementById('det-interes').textContent = formatMoney(credito.total_interes);
    document.getElementById('det-gastos').textContent = formatMoney(credito.gastos_administrativos);
    document.getElementById('det-cuota').textContent = formatMoney(credito.cuota_base);
    document.getElementById('det-ahorro-cuota').textContent = formatMoney(credito.ahorro_programado_cuota);
    document.getElementById('det-cuota-total').textContent = formatMoney(credito.cuota_con_ahorro);

    // Progreso
    const cuotasPagadas = credito.cuotas_pagadas || 0;
    const progresoPct = Math.round((cuotasPagadas / credito.plazo) * 100);
    document.getElementById('det-progreso-text').textContent = `${cuotasPagadas}/${credito.plazo} cuotas`;
    document.getElementById('det-progreso-pct').textContent = `${progresoPct}%`;
    document.getElementById('det-progreso-bar').style.width = `${progresoPct}%`;

    // Fechas
    document.getElementById('det-fecha-desembolso').textContent = formatDate(credito.fecha_desembolso);
    document.getElementById('det-fecha-primer-pago').textContent = formatDate(credito.fecha_primer_pago);
    document.getElementById('det-fecha-fin').textContent = formatDate(credito.fecha_fin_credito);
    document.getElementById('det-dia-pago').textContent = `Día ${credito.dia_pago} de cada mes`;

    // Ahorro
    const ahorroAcumulado = credito.ahorro_programado_cuota * cuotasPagadas;
    const ahorroPendiente = credito.ahorro_programado_total - ahorroAcumulado;
    document.getElementById('det-ahorro-total').textContent = formatMoney(credito.ahorro_programado_total);
    document.getElementById('det-ahorro-acumulado').textContent = formatMoney(ahorroAcumulado);
    document.getElementById('det-ahorro-pendiente').textContent = formatMoney(ahorroPendiente);

    // Cargar tabla de amortización
    await loadAmortizacionTable(creditoId);

    // Configurar botón de registrar pago
    const btnRegistrarPago = document.getElementById('btn-registrar-pago');
    if (btnRegistrarPago) {
        const canPay = credito.estado_credito === 'ACTIVO' || credito.estado_credito === 'MOROSO';
        btnRegistrarPago.style.display = canPay ? 'inline-flex' : 'none';
        btnRegistrarPago.onclick = () => openNextPaymentModal(creditoId);
    }

    // Abrir modal
    const modal = document.getElementById('ver-credito-modal');
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
}

// ==========================================
// TABLA DE AMORTIZACIÓN
// ==========================================
async function loadAmortizacionTable(creditoId) {
    const tbody = document.getElementById('amortizacion-table-body');
    tbody.innerHTML = '<tr><td colspan="10" class="text-center">Cargando...</td></tr>';

    try {
        const supabase = window.getSupabaseClient();
        const { data: cuotas, error } = await supabase
            .from('ic_creditos_amortizacion')
            .select('*')
            .eq('id_credito', creditoId)
            .order('numero_cuota', { ascending: true });

        if (error) throw error;

        if (!cuotas || cuotas.length === 0) {
            tbody.innerHTML = '<tr><td colspan="10" class="text-center">No hay datos de amortización</td></tr>';
            return;
        }

        tbody.innerHTML = cuotas.map(cuota => {
            const estadoBadge = getEstadoCuotaBadge(cuota.estado_cuota);
            const canPay = cuota.estado_cuota === 'PENDIENTE' || cuota.estado_cuota === 'VENCIDO';

            return `
                <tr class="${cuota.estado_cuota === 'PAGADO' ? 'row-paid' : ''}">
                    <td class="text-center">${cuota.numero_cuota}</td>
                    <td>${formatDateShort(cuota.fecha_vencimiento)}</td>
                    <td class="text-right">${formatMoney(cuota.pago_capital)}</td>
                    <td class="text-right">${formatMoney(cuota.pago_interes)}</td>
                    <td class="text-right">${formatMoney(cuota.cuota_base)}</td>
                    <td class="text-right">${formatMoney(cuota.ahorro_programado)}</td>
                    <td class="text-right"><strong>${formatMoney(cuota.cuota_total)}</strong></td>
                    <td class="text-right">${formatMoney(cuota.saldo_capital)}</td>
                    <td>${estadoBadge}</td>
                    <td>
                        ${canPay ? `<button class="btn-pagar-cuota" onclick="openPaymentModal('${cuota.id_detalle}')">
                            <i class="fas fa-dollar-sign"></i> Pagar
                        </button>` : '<span class="text-muted">-</span>'}
                    </td>
                </tr>
            `;
        }).join('');

    } catch (error) {
        console.error('Error loading amortización:', error);
        tbody.innerHTML = '<tr><td colspan="10" class="text-center text-danger">Error al cargar datos</td></tr>';
    }
}

function getEstadoCuotaBadge(estado) {
    const badges = {
        'PAGADO': '<span class="badge badge-pagado">Pagado</span>',
        'PENDIENTE': '<span class="badge badge-pendiente">Pendiente</span>',
        'VENCIDO': '<span class="badge badge-vencido">Vencido</span>',
        'PARCIAL': '<span class="badge badge-pendiente">Parcial</span>',
        'CONDONADO': '<span class="badge badge-cancelado">Condonado</span>'
    };
    return badges[estado] || `<span class="badge">${estado}</span>`;
}

// ==========================================
// MODAL DE PAGO
// ==========================================
async function openPaymentModal(detalleId) {
    try {
        const supabase = window.getSupabaseClient();
        const { data: cuota, error } = await supabase
            .from('ic_creditos_amortizacion')
            .select('*')
            .eq('id_detalle', detalleId)
            .single();

        if (error) throw error;

        currentViewingCuota = cuota;

        // Llenar información
        document.getElementById('pago-numero-cuota').textContent = cuota.numero_cuota;
        document.getElementById('pago-fecha-vencimiento').textContent = formatDate(cuota.fecha_vencimiento);
        document.getElementById('pago-monto-cuota').textContent = formatMoney(cuota.cuota_total);
        document.getElementById('pago-monto').value = cuota.cuota_total.toFixed(2);
        document.getElementById('pago-fecha').valueAsDate = new Date();
        document.getElementById('pago-referencia').value = '';
        document.getElementById('pago-observaciones').value = '';

        // Configurar botón confirmar
        const btnConfirmar = document.getElementById('btn-confirmar-pago');
        btnConfirmar.onclick = () => confirmarPago();

        // Abrir modal
        const modal = document.getElementById('registrar-pago-modal');
        modal.classList.remove('hidden');

    } catch (error) {
        console.error('Error opening payment modal:', error);
        alert('Error al cargar datos de la cuota');
    }
}

async function openNextPaymentModal(creditoId) {
    try {
        const supabase = window.getSupabaseClient();
        const { data: cuotas, error } = await supabase
            .from('ic_creditos_amortizacion')
            .select('*')
            .eq('id_credito', creditoId)
            .in('estado_cuota', ['PENDIENTE', 'VENCIDO'])
            .order('numero_cuota', { ascending: true })
            .limit(1);

        if (error) throw error;

        if (!cuotas || cuotas.length === 0) {
            alert('No hay cuotas pendientes de pago');
            return;
        }

        openPaymentModal(cuotas[0].id_detalle);

    } catch (error) {
        console.error('Error finding next payment:', error);
        alert('Error al buscar cuota pendiente');
    }
}

// ==========================================
// CONFIRMAR PAGO
// ==========================================
async function confirmarPago() {
    if (!currentViewingCuota || !currentViewingCredito) {
        alert('Error: No hay datos de pago');
        return;
    }

    const btnConfirmar = document.getElementById('btn-confirmar-pago');
    btnConfirmar.disabled = true;
    btnConfirmar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando...';

    try {
        const supabase = window.getSupabaseClient();
        const currentUser = getCurrentUser();

        const fechaPago = document.getElementById('pago-fecha').value;
        const montoPagado = parseFloat(document.getElementById('pago-monto').value);
        const metodoPago = document.getElementById('pago-metodo').value;
        const referencia = document.getElementById('pago-referencia').value;
        const observaciones = document.getElementById('pago-observaciones').value;

        if (!fechaPago || isNaN(montoPagado) || montoPagado <= 0) {
            alert('Por favor complete los datos del pago');
            return;
        }

        // 1. Registrar el pago
        const { error: errorPago } = await supabase
            .from('ic_creditos_pagos')
            .insert({
                id_detalle: currentViewingCuota.id_detalle,
                id_credito: currentViewingCredito.id_credito,
                fecha_pago: fechaPago,
                monto_pagado: montoPagado,
                metodo_pago: metodoPago,
                referencia_pago: referencia,
                observaciones: observaciones,
                cobrado_por: currentUser?.id || null
            });

        if (errorPago) throw errorPago;

        // 2. Actualizar estado de la cuota
        const nuevoEstado = montoPagado >= currentViewingCuota.cuota_total ? 'PAGADO' : 'PARCIAL';
        const { error: errorCuota } = await supabase
            .from('ic_creditos_amortizacion')
            .update({
                estado_cuota: nuevoEstado,
                requiere_cobro: false,
                recordatorio_enviado: false
            })
            .eq('id_detalle', currentViewingCuota.id_detalle);

        if (errorCuota) throw errorCuota;

        // 3. Actualizar contador de cuotas pagadas en el crédito
        if (nuevoEstado === 'PAGADO') {
            const nuevasCuotasPagadas = (currentViewingCredito.cuotas_pagadas || 0) + 1;
            const nuevoEstadoCredito = nuevasCuotasPagadas >= currentViewingCredito.plazo ? 'CANCELADO' : 'ACTIVO';

            const { error: errorCredito } = await supabase
                .from('ic_creditos')
                .update({
                    cuotas_pagadas: nuevasCuotasPagadas,
                    estado_credito: nuevoEstadoCredito
                })
                .eq('id_credito', currentViewingCredito.id_credito);

            if (errorCredito) throw errorCredito;

            // Actualizar ahorro a ACUMULADO
            const { error: errorAhorro } = await supabase
                .from('ic_creditos_ahorro')
                .update({ estado: 'ACUMULADO' })
                .eq('id_credito', currentViewingCredito.id_credito)
                .eq('numero_cuota', currentViewingCuota.numero_cuota);

            if (errorAhorro) console.error('Error updating ahorro:', errorAhorro);
        }

        // Cerrar modal y recargar
        closeModal('registrar-pago-modal');
        alert('✅ Pago registrado exitosamente');

        // Recargar datos
        await loadCreditos();
        await loadAmortizacionTable(currentViewingCredito.id_credito);

        // Actualizar datos del modal principal
        const creditoActualizado = allCreditos.find(c => c.id_credito === currentViewingCredito.id_credito);
        if (creditoActualizado) {
            currentViewingCredito = creditoActualizado;
            // Actualizar progreso
            const cuotasPagadas = creditoActualizado.cuotas_pagadas || 0;
            const progresoPct = Math.round((cuotasPagadas / creditoActualizado.plazo) * 100);
            document.getElementById('det-progreso-text').textContent = `${cuotasPagadas}/${creditoActualizado.plazo} cuotas`;
            document.getElementById('det-progreso-pct').textContent = `${progresoPct}%`;
            document.getElementById('det-progreso-bar').style.width = `${progresoPct}%`;

            // Actualizar ahorro
            const ahorroAcumulado = creditoActualizado.ahorro_programado_cuota * cuotasPagadas;
            document.getElementById('det-ahorro-acumulado').textContent = formatMoney(ahorroAcumulado);
            document.getElementById('det-ahorro-pendiente').textContent = formatMoney(creditoActualizado.ahorro_programado_total - ahorroAcumulado);
        }

    } catch (error) {
        console.error('Error al registrar pago:', error);
        alert('Error al registrar el pago: ' + (error.message || 'Error desconocido'));
    } finally {
        btnConfirmar.disabled = false;
        btnConfirmar.innerHTML = '<i class="fas fa-check"></i> Confirmar Pago';
    }
}

// ==========================================
// UTILIDADES
// ==========================================
function formatMoney(amount) {
    return '$' + parseFloat(amount || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    const options = { year: 'numeric', month: 'short', day: '2-digit' };
    return date.toLocaleDateString('es-ES', options);
}

function formatDateShort(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function showErrorMessage(message) {
    console.error(message);
    // Implementar toast o notificación si está disponible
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
