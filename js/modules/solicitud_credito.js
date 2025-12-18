/**
 * INKA CORP - Módulo de Solicitud de Crédito
 * Gestión de solicitudes de crédito
 */

// ==========================================
// ESTADO DEL MÓDULO
// ==========================================
let allSolicitudes = [];
let filteredSolicitudes = [];
let currentEstadoFilter = '';
let editingSolicitudId = null;

// ==========================================
// INICIALIZACIÓN
// ==========================================
async function initSolicitudCreditoModule() {
    console.log('Inicializando módulo de Solicitud de Crédito...');

    // Configurar event listeners
    setupSolicitudEventListeners();

    // Cargar datos
    await loadSolicitudes();
}

function setupSolicitudEventListeners() {
    // Búsqueda
    const searchInput = document.getElementById('search-solicitudes');
    if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
            filterSolicitudes();
        }, 300));
    }

    // Tabs de estado
    const estadoTabs = document.querySelectorAll('.estado-tab');
    estadoTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            estadoTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentEstadoFilter = tab.dataset.estado || '';
            filterSolicitudes();
        });
    });

    // Botón nueva solicitud
    const btnNuevaSolicitud = document.getElementById('btn-nueva-solicitud');
    if (btnNuevaSolicitud) {
        btnNuevaSolicitud.addEventListener('click', () => openSolicitudModal());
    }

    // Estado civil - mostrar/ocultar sección cónyuge
    const estadoCivil = document.getElementById('form-estado-civil');
    if (estadoCivil) {
        estadoCivil.addEventListener('change', () => {
            const conyugeSection = document.getElementById('form-conyuge-section');
            const requiresConyuge = ['CASADO', 'UNION_LIBRE'].includes(estadoCivil.value);
            if (conyugeSection) {
                conyugeSection.classList.toggle('hidden', !requiresConyuge);
            }
        });
    }

    // Guardar solicitud
    const btnGuardar = document.getElementById('btn-guardar-solicitud');
    if (btnGuardar) {
        btnGuardar.addEventListener('click', () => saveSolicitud());
    }

    // Modal close handlers
    setupModalCloseHandlers('solicitud-modal');
    setupModalCloseHandlers('ver-solicitud-modal');
}

function setupModalCloseHandlers(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.querySelectorAll('[data-close-modal]').forEach(el => {
            el.addEventListener('click', () => closeModal(modalId));
        });
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('hidden');
        // Restaurar scroll del body
        document.body.style.overflow = '';
    }
}

// ==========================================
// CARGAR DATOS
// ==========================================
async function loadSolicitudes() {
    const tableBody = document.getElementById('solicitudes-table-body');

    try {
        const client = getSupabaseClient();
        const user = getCurrentUser();

        let query = client
            .from('ic_solicitud_de_credito')
            .select('*')
            .order('solicitudid', { ascending: false });

        // Si no es admin, solo ver las propias (RLS ya debería manejar esto)
        // Pero lo dejamos explícito para claridad

        const { data, error } = await query;

        if (error) throw error;

        allSolicitudes = data || [];
        filteredSolicitudes = [...allSolicitudes];

        updateEstadoCounts();
        renderSolicitudesTable(filteredSolicitudes);

    } catch (error) {
        console.error('Error loading solicitudes:', error);
        tableBody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center" style="padding: 3rem;">
                    <i class="fas fa-exclamation-triangle" style="font-size: 2rem; color: var(--error);"></i>
                    <p style="margin-top: 1rem; color: var(--error-light);">Error al cargar las solicitudes</p>
                    <p style="color: var(--gray-500); font-size: 0.875rem;">${error.message}</p>
                </td>
            </tr>
        `;
    }
}

// ==========================================
// ACTUALIZAR CONTADORES
// ==========================================
function updateEstadoCounts() {
    const counts = {
        all: allSolicitudes.length,
        PENDIENTE: 0,
        APROBADA: 0,
        COLOCADA: 0,
        ANULADA: 0
    };

    allSolicitudes.forEach(s => {
        const estado = (s.estado || 'PENDIENTE').toUpperCase();
        if (counts.hasOwnProperty(estado)) {
            counts[estado]++;
        }
    });

    // Actualizar badges
    const countAll = document.getElementById('count-all');
    if (countAll) countAll.textContent = counts.all;

    const countPendiente = document.getElementById('count-pendiente');
    if (countPendiente) countPendiente.textContent = counts.PENDIENTE;

    const countAprobada = document.getElementById('count-aprobada');
    if (countAprobada) countAprobada.textContent = counts.APROBADA;

    const countColocada = document.getElementById('count-colocada');
    if (countColocada) countColocada.textContent = counts.COLOCADA;

    const countAnulada = document.getElementById('count-anulada');
    if (countAnulada) countAnulada.textContent = counts.ANULADA;
}

// ==========================================
// FILTRAR SOLICITUDES
// ==========================================
function filterSolicitudes() {
    const searchTerm = (document.getElementById('search-solicitudes')?.value || '').toLowerCase().trim();

    filteredSolicitudes = allSolicitudes.filter(solicitud => {
        // Filtro de búsqueda
        const matchesSearch = !searchTerm ||
            (solicitud.nombresocio || '').toLowerCase().includes(searchTerm) ||
            (solicitud.cedulasocio || '').toLowerCase().includes(searchTerm) ||
            (solicitud.solicitudid || '').toLowerCase().includes(searchTerm);

        // Filtro de estado
        const estado = (solicitud.estado || 'PENDIENTE').toUpperCase();
        const matchesEstado = !currentEstadoFilter || estado === currentEstadoFilter;

        return matchesSearch && matchesEstado;
    });

    renderSolicitudesTable(filteredSolicitudes);
}

// ==========================================
// RENDERIZAR TABLA
// ==========================================
function renderSolicitudesTable(solicitudes) {
    const tableBody = document.getElementById('solicitudes-table-body');
    const emptyMessage = document.getElementById('solicitudes-empty');
    const tableContainer = tableBody?.closest('.table-container');

    if (!solicitudes || solicitudes.length === 0) {
        if (tableContainer) tableContainer.style.display = 'none';
        if (emptyMessage) emptyMessage.classList.remove('hidden');
        return;
    }

    if (tableContainer) tableContainer.style.display = '';
    if (emptyMessage) emptyMessage.classList.add('hidden');

    tableBody.innerHTML = solicitudes.map(solicitud => {
        const estado = (solicitud.estado || 'PENDIENTE').toUpperCase();
        const estadoBadge = getEstadoBadge(estado);
        const monto = formatMoney(solicitud.monto);
        const fechaSolicitud = formatSolicitudDate(solicitud.solicitudid);

        return `
            <tr>
                <td>
                    <div class="fecha-solicitud">
                        <i class="fas fa-calendar-alt"></i>
                        <span>${fechaSolicitud}</span>
                    </div>
                </td>
                <td style="font-weight: 500;">${solicitud.nombresocio || '-'}</td>
                <td>${solicitud.cedulasocio || '-'}</td>
                <td class="monto-cell">$${monto}</td>
                <td>${estadoBadge}</td>
                <td>
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="btn btn-secondary btn-sm" onclick="viewSolicitud('${solicitud.solicitudid}')" title="Ver detalles">
                            <i class="fas fa-eye"></i>
                        </button>
                        ${isAdmin() ? `
                            <button class="btn btn-secondary btn-sm" onclick="editSolicitud('${solicitud.solicitudid}')" title="Editar">
                                <i class="fas fa-edit"></i>
                            </button>
                        ` : ''}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

// Función para formatear el ID de solicitud (timestamp) a fecha legible
function formatSolicitudDate(solicitudId) {
    if (!solicitudId) return '-';

    try {
        const idStr = String(solicitudId);

        // Patrón 1: Formato SOL-TIMESTAMP36-RANDOM
        if (idStr.startsWith('SOL-')) {
            const parts = idStr.split('-');
            if (parts.length >= 2) {
                const timestamp = parseInt(parts[1], 36);
                if (timestamp && !isNaN(timestamp)) {
                    const formatted = formatTimestampToDate(timestamp);
                    if (formatted) return formatted;
                }
            }
        }

        // Patrón 2: Formato YYYYMMDDHHMMSS... (14+ dígitos que empiezan con 202)
        if (/^202\d{11,}/.test(idStr)) {
            // Extraer YYYY MM DD HH MM SS
            const year = parseInt(idStr.substring(0, 4));
            const month = parseInt(idStr.substring(4, 6)) - 1; // 0-indexed
            const day = parseInt(idStr.substring(6, 8));
            const hour = parseInt(idStr.substring(8, 10));
            const minute = parseInt(idStr.substring(10, 12));

            if (year >= 2020 && year <= 2030 && month >= 0 && month <= 11 && day >= 1 && day <= 31) {
                const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
                const diaStr = day.toString().padStart(2, '0');
                const horaStr = (hour || 0).toString().padStart(2, '0');
                const minStr = (minute || 0).toString().padStart(2, '0');

                return `${diaStr} ${meses[month]} ${year}<br><small style="color: var(--gray-500);">${horaStr}:${minStr}</small>`;
            }
        }

        // Patrón 3: Timestamp en milisegundos (13 dígitos)
        if (/^\d{13}$/.test(idStr)) {
            const timestamp = parseInt(idStr);
            const formatted = formatTimestampToDate(timestamp);
            if (formatted) return formatted;
        }

        // Patrón 4: Timestamp en segundos (10 dígitos)
        if (/^\d{10}$/.test(idStr)) {
            const timestamp = parseInt(idStr) * 1000;
            const formatted = formatTimestampToDate(timestamp);
            if (formatted) return formatted;
        }

        // Si no coincide con ningún patrón, mostrar el ID truncado
        return `<small style="font-family: monospace;">${idStr.length > 12 ? idStr.substring(0, 12) + '...' : idStr}</small>`;
    } catch (e) {
        return `<small>${String(solicitudId).substring(0, 12)}...</small>`;
    }
}

function formatTimestampToDate(timestamp) {
    const date = new Date(timestamp);
    const year = date.getFullYear();

    if (year >= 2020 && year <= 2030) {
        const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
        const dia = date.getDate().toString().padStart(2, '0');
        const mes = meses[date.getMonth()];
        const anio = date.getFullYear();
        const hora = date.getHours().toString().padStart(2, '0');
        const minutos = date.getMinutes().toString().padStart(2, '0');

        return `${dia} ${mes} ${anio}<br><small style="color: var(--gray-500);">${hora}:${minutos}</small>`;
    }

    return null;
}

function getEstadoBadge(estado) {
    switch (estado) {
        case 'PENDIENTE':
            return '<span class="badge badge-pendiente">PENDIENTE</span>';
        case 'APROBADA':
            return '<span class="badge badge-aprobada">APROBADA</span>';
        case 'COLOCADA':
            return '<span class="badge badge-colocada">COLOCADA</span>';
        case 'ANULADA':
            return '<span class="badge badge-anulada">ANULADA</span>';
        default:
            return `<span class="badge badge-gold">${estado}</span>`;
    }
}

// ==========================================
// MODAL NUEVA/EDITAR SOLICITUD
// ==========================================
function openSolicitudModal(solicitud = null) {
    const modal = document.getElementById('solicitud-modal');
    const title = document.getElementById('solicitud-modal-title');
    const form = document.getElementById('solicitud-form');
    const estadoGroup = document.getElementById('form-estado-group');
    const conyugeSection = document.getElementById('form-conyuge-section');

    editingSolicitudId = solicitud?.solicitudid || null;

    if (solicitud) {
        // Modo edición
        title.textContent = 'Editar Solicitud de Crédito';

        // Llenar campos
        document.getElementById('form-nombre').value = solicitud.nombresocio || '';
        document.getElementById('form-cedula').value = solicitud.cedulasocio || '';
        document.getElementById('form-whatsapp').value = solicitud.whatsappsocio || '';
        document.getElementById('form-pais').value = solicitud.paisresidencia || '';
        document.getElementById('form-direccion').value = solicitud.direccionsocio || '';
        document.getElementById('form-estado-civil').value = solicitud.estadocivil || '';

        document.getElementById('form-nombre-conyuge').value = solicitud.nombreconyuge || '';
        document.getElementById('form-pais-conyuge').value = solicitud.paisresidenciaconyuge || '';
        document.getElementById('form-whatsapp-conyuge').value = solicitud.whatsappconyuge || '';

        document.getElementById('form-nombre-referencia').value = solicitud.nombrereferencia || '';
        document.getElementById('form-whatsapp-referencia').value = solicitud.whatsappreferencia || '';

        document.getElementById('form-bien').value = solicitud.bien || '';
        document.getElementById('form-monto').value = solicitud.monto || '';
        document.getElementById('form-estado').value = solicitud.estado || 'PENDIENTE';

        // Mostrar selector de estado solo para admin
        if (isAdmin()) {
            estadoGroup.style.display = '';
        }

        // Mostrar cónyuge si aplica
        if (['CASADO', 'UNION_LIBRE'].includes(solicitud.estadocivil)) {
            conyugeSection.classList.remove('hidden');
        }
    } else {
        // Modo creación
        title.textContent = 'Nueva Solicitud de Crédito';
        form.reset();
        document.getElementById('form-pais').value = 'Ecuador';
        estadoGroup.style.display = 'none';
        conyugeSection.classList.add('hidden');
    }

    // Limpiar mensajes
    showInlineMessage(document.getElementById('solicitud-form-message'), '', '');

    modal.classList.remove('hidden');
}

function editSolicitud(solicitudId) {
    const solicitud = allSolicitudes.find(s => s.solicitudid === solicitudId);
    if (solicitud) {
        openSolicitudModal(solicitud);
    }
}

// ==========================================
// GUARDAR SOLICITUD
// ==========================================
async function saveSolicitud() {
    const messageEl = document.getElementById('solicitud-form-message');
    const btnGuardar = document.getElementById('btn-guardar-solicitud');

    // Validar campos requeridos
    const nombre = document.getElementById('form-nombre').value.trim();
    const cedula = document.getElementById('form-cedula').value.trim();
    const whatsapp = document.getElementById('form-whatsapp').value.trim();
    const direccion = document.getElementById('form-direccion').value.trim();
    const nombreRef = document.getElementById('form-nombre-referencia').value.trim();
    const whatsappRef = document.getElementById('form-whatsapp-referencia').value.trim();
    const monto = parseFloat(document.getElementById('form-monto').value) || 0;

    if (!nombre || !cedula || !whatsapp || !direccion || !nombreRef || !whatsappRef || monto <= 0) {
        showInlineMessage(messageEl, 'Por favor complete todos los campos obligatorios', 'error');
        return;
    }

    btnGuardar.disabled = true;

    try {
        const client = getSupabaseClient();

        const solicitudData = {
            nombresocio: nombre,
            cedulasocio: cedula,
            whatsappsocio: whatsapp,
            direccionsocio: direccion,
            paisresidencia: document.getElementById('form-pais').value.trim() || null,
            estadocivil: document.getElementById('form-estado-civil').value || null,
            nombreconyuge: document.getElementById('form-nombre-conyuge').value.trim() || null,
            paisresidenciaconyuge: document.getElementById('form-pais-conyuge').value.trim() || null,
            whatsappconyuge: document.getElementById('form-whatsapp-conyuge').value.trim() || null,
            nombrereferencia: nombreRef,
            whatsappreferencia: whatsappRef,
            bien: document.getElementById('form-bien').value.trim() || null,
            monto: monto
        };

        if (editingSolicitudId) {
            // Actualizar existente
            if (isAdmin()) {
                solicitudData.estado = document.getElementById('form-estado').value;
            }

            const { error } = await client
                .from('ic_solicitud_de_credito')
                .update(solicitudData)
                .eq('solicitudid', editingSolicitudId);

            if (error) throw error;

            showInlineMessage(messageEl, 'Solicitud actualizada correctamente', 'success');
        } else {
            // Crear nueva
            solicitudData.solicitudid = generateSolicitudId();
            solicitudData.estado = 'PENDIENTE';

            const { error } = await client
                .from('ic_solicitud_de_credito')
                .insert([solicitudData]);

            if (error) throw error;

            showInlineMessage(messageEl, 'Solicitud creada correctamente', 'success');
        }

        // Recargar datos
        await loadSolicitudes();

        // Cerrar modal después de un momento
        setTimeout(() => {
            closeModal('solicitud-modal');
        }, 1500);

    } catch (error) {
        console.error('Error saving solicitud:', error);
        showInlineMessage(messageEl, `Error: ${error.message}`, 'error');
    } finally {
        btnGuardar.disabled = false;
    }
}

function generateSolicitudId() {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `SOL-${timestamp}-${random}`;
}

// ==========================================
// VER SOLICITUD
// ==========================================
function viewSolicitud(solicitudId) {
    const solicitud = allSolicitudes.find(s => s.solicitudid === solicitudId);
    if (!solicitud) return;

    // Guardar solicitud actual para PDF
    currentViewingSolicitud = solicitud;
    setupPDFButton();

    const content = document.getElementById('ver-solicitud-content');
    const estado = (solicitud.estado || 'PENDIENTE').toUpperCase();
    const estadoBadge = getEstadoBadge(estado);
    const fechaSolicitud = formatSolicitudDate(solicitud.solicitudid);

    // Recopilar todas las fotos disponibles
    const fotos = [];
    if (solicitud.fotoidentidad) fotos.push({ url: solicitud.fotoidentidad, label: 'Identidad' });
    if (solicitud.fotodireccion) fotos.push({ url: solicitud.fotodireccion, label: 'Dirección' });
    if (solicitud.fotoconid) fotos.push({ url: solicitud.fotoconid, label: 'Foto con ID' });
    if (solicitud.fotoidentidadconyuge) fotos.push({ url: solicitud.fotoidentidadconyuge, label: 'ID Cónyuge' });
    if (solicitud.fotoidentidadreferencia) fotos.push({ url: solicitud.fotoidentidadreferencia, label: 'ID Referencia' });
    if (solicitud.fotobien) fotos.push({ url: solicitud.fotobien, label: 'Bien/Garantía' });
    if (solicitud.fotofirma) fotos.push({ url: solicitud.fotofirma, label: 'Firma' });
    if (solicitud.fotofirmaconyuge) fotos.push({ url: solicitud.fotofirmaconyuge, label: 'Firma Cónyuge' });

    content.innerHTML = `
        <div class="solicitud-header-info">
            <div class="solicitud-fecha">
                <div class="label">Fecha de Solicitud</div>
                <div class="fecha-value">
                    <i class="fas fa-calendar-alt"></i>
                    ${fechaSolicitud}
                </div>
            </div>
            <div class="solicitud-estado">
                <div class="label">Estado</div>
                ${estadoBadge}
            </div>
        </div>
        
        <div class="monto-destacado">
            <div class="monto-label">
                <i class="fas fa-dollar-sign"></i> MONTO SOLICITADO
            </div>
            <div class="monto-valor">$${formatMoney(solicitud.monto)}</div>
        </div>
        
        <!-- Datos del Solicitante -->
        <div class="seccion-datos">
            <h4 class="seccion-titulo">
                <i class="fas fa-user"></i> Datos del Solicitante
            </h4>
            <div class="datos-grid">
                <div class="dato-item">
                    <div class="dato-label">Nombre Completo</div>
                    <div class="dato-valor">${solicitud.nombresocio || '-'}</div>
                </div>
                <div class="dato-item">
                    <div class="dato-label">Cédula</div>
                    <div class="dato-valor">${solicitud.cedulasocio || '-'}</div>
                </div>
                <div class="dato-item">
                    <div class="dato-label">WhatsApp</div>
                    <div class="dato-valor">
                        ${solicitud.whatsappsocio ? `
                            <a href="https://wa.me/${solicitud.whatsappsocio}" target="_blank" class="whatsapp-link">
                                <i class="fab fa-whatsapp"></i> ${solicitud.whatsappsocio}
                            </a>
                        ` : '-'}
                    </div>
                </div>
                <div class="dato-item">
                    <div class="dato-label">Estado Civil</div>
                    <div class="dato-valor">${solicitud.estadocivil || '-'}</div>
                </div>
                <div class="dato-item full-width">
                    <div class="dato-label">Dirección</div>
                    <div class="dato-valor">${solicitud.direccionsocio || '-'}</div>
                </div>
            </div>
        </div>
        
        ${solicitud.nombreconyuge ? `
        <!-- Datos del Cónyuge -->
        <div class="seccion-datos">
            <h4 class="seccion-titulo">
                <i class="fas fa-ring"></i> Datos del Cónyuge
            </h4>
            <div class="datos-grid">
                <div class="dato-item">
                    <div class="dato-label">Nombre</div>
                    <div class="dato-valor">${solicitud.nombreconyuge}</div>
                </div>
                <div class="dato-item">
                    <div class="dato-label">WhatsApp</div>
                    <div class="dato-valor">
                        ${solicitud.whatsappconyuge ? `
                            <a href="https://wa.me/${solicitud.whatsappconyuge}" target="_blank" class="whatsapp-link">
                                <i class="fab fa-whatsapp"></i> ${solicitud.whatsappconyuge}
                            </a>
                        ` : '-'}
                    </div>
                </div>
            </div>
        </div>
        ` : ''}
        
        ${solicitud.nombrereferencia ? `
        <!-- Referencia Personal -->
        <div class="seccion-datos">
            <h4 class="seccion-titulo">
                <i class="fas fa-user-check"></i> Referencia Personal
            </h4>
            <div class="datos-grid">
                <div class="dato-item">
                    <div class="dato-label">Nombre</div>
                    <div class="dato-valor">${solicitud.nombrereferencia}</div>
                </div>
                <div class="dato-item">
                    <div class="dato-label">WhatsApp</div>
                    <div class="dato-valor">
                        ${solicitud.whatsappreferencia ? `
                            <a href="https://wa.me/${solicitud.whatsappreferencia}" target="_blank" class="whatsapp-link">
                                <i class="fab fa-whatsapp"></i> ${solicitud.whatsappreferencia}
                            </a>
                        ` : '-'}
                    </div>
                </div>
            </div>
        </div>
        ` : ''}
        
        ${solicitud.bien ? `
        <!-- Bien como Garantía -->
        <div class="seccion-datos">
            <h4 class="seccion-titulo">
                <i class="fas fa-building"></i> Bien que dispongo
            </h4>
            <div class="dato-valor">${solicitud.bien}</div>
        </div>
        ` : ''}
        
        ${fotos.length > 0 ? `
        <!-- Galería de Fotos -->
        <div class="seccion-datos">
            <h4 class="seccion-titulo">
                <i class="fas fa-images"></i> Documentos y Fotos (${fotos.length})
            </h4>
            <div class="fotos-galeria">
                ${fotos.map((foto, index) => `
                    <div class="foto-item" onclick="openImageModal('${foto.url}', '${foto.label}')">
                        <img src="${foto.url}" alt="${foto.label}" loading="lazy" onerror="this.parentElement.style.display='none'">
                        <div class="foto-label">${foto.label}</div>
                        <div class="foto-overlay">
                            <i class="fas fa-search-plus"></i>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
        ` : ''}
    `;

    // Mostrar botón de editar solo para admin
    const btnEditar = document.getElementById('btn-editar-estado');
    if (btnEditar) {
        btnEditar.style.display = isAdmin() ? 'inline-flex' : 'none';
        btnEditar.onclick = () => {
            closeModal('ver-solicitud-modal');
            editSolicitud(solicitudId);
        };
    }

    // Configurar y mostrar botón de conceder crédito
    setupConcederCreditoButton();
    updateConcederCreditoButtonVisibility(solicitud);

    const modal = document.getElementById('ver-solicitud-modal');
    modal.classList.remove('hidden');

    // Bloquear scroll del body
    document.body.style.overflow = 'hidden';
}

// Función para abrir imagen en modal grande
function openImageModal(url, label) {
    // Crear modal de imagen si no existe
    let imageModal = document.getElementById('image-modal');
    if (!imageModal) {
        imageModal = document.createElement('div');
        imageModal.id = 'image-modal';
        imageModal.className = 'image-modal hidden';
        imageModal.innerHTML = `
            <div class="image-modal-backdrop" onclick="closeImageModal()"></div>
            <div class="image-modal-content">
                <button class="image-modal-close" onclick="closeImageModal()">
                    <i class="fas fa-times"></i>
                </button>
                <img id="image-modal-img" src="" alt="">
                <div id="image-modal-label" class="image-modal-label"></div>
            </div>
        `;
        document.body.appendChild(imageModal);
    }

    document.getElementById('image-modal-img').src = url;
    document.getElementById('image-modal-label').textContent = label;
    imageModal.classList.remove('hidden');
}

function closeImageModal() {
    const imageModal = document.getElementById('image-modal');
    if (imageModal) {
        imageModal.classList.add('hidden');
    }
}

// Variable para guardar la solicitud actual en visualización
let currentViewingSolicitud = null;

// Event listener para el botón de generar PDF
function setupPDFButton() {
    const btnPDF = document.getElementById('btn-generar-pdf');
    if (btnPDF) {
        btnPDF.onclick = async () => {
            if (currentViewingSolicitud) {
                btnPDF.disabled = true;
                btnPDF.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generando...';
                try {
                    await generateSolicitudPDF(currentViewingSolicitud);
                } catch (error) {
                    console.error('Error generating PDF:', error);
                    showInlineMessage(document.getElementById('solicitudes-message'),
                        'Error al generar PDF: ' + error.message, 'error');
                } finally {
                    btnPDF.disabled = false;
                    btnPDF.innerHTML = '<i class="fas fa-file-pdf"></i> Generar PDF';
                }
            }
        };
    }
}

// ==========================================
// GENERAR PDF DE SOLICITUD
// ==========================================
async function generateSolicitudPDF(solicitud) {
    if (!solicitud) {
        throw new Error('No hay datos de solicitud para generar el PDF');
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');

    // Colores corporativos INKA CORP
    const colors = {
        primary: [11, 78, 50],       // #0B4E32
        secondary: [22, 115, 54],    // #167336
        tertiary: [17, 76, 89],      // #114C59
        gold: [242, 187, 58],        // #F2BB3A
        contrast1: [191, 75, 33],    // #BF4B21
        textDark: [51, 51, 51],      // #333
        lightGray: [240, 240, 240]   // #f0f0f0
    };

    const nombreSocio = solicitud.nombresocio || '[NOMBRE NO ESPECIFICADO]';

    // Configuración de página
    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 20;
    const contentWidth = pageWidth - (margin * 2);

    // Función para cargar imagen como base64 (JPEG para fotos)
    const loadImageAsBase64 = (url) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = img.width;
                canvas.height = img.height;
                ctx.drawImage(img, 0, 0);
                resolve(canvas.toDataURL('image/jpeg', 0.8));
            };
            img.onerror = () => resolve(null);
            img.src = url;
        });
    };

    // Función para cargar logo como PNG (preserva transparencia)
    const loadLogoAsBase64 = (url) => {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                canvas.width = img.width;
                canvas.height = img.height;
                ctx.drawImage(img, 0, 0);
                resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = () => resolve(null);
            img.src = url;
        });
    };

    try {
        // Cargar logo (usando PNG para preservar transparencia)
        const logoUrl = 'https://i.ibb.co/3mC22Hc4/inka-corp.png';
        const logoBase64 = await loadLogoAsBase64(logoUrl);


        // Header con colores corporativos
        doc.setFillColor(...colors.primary);
        doc.rect(0, 0, pageWidth, 40, 'F');

        // Logo con fondo blanco y sombra para destacar
        if (logoBase64) {
            try {
                const logoSize = 30;
                const logoCenterX = 12 + logoSize / 2; // Centro X del logo
                const logoCenterY = 5 + logoSize / 2;  // Centro Y del logo
                const circleRadius = logoSize / 2 + 2; // Radio del círculo (un poco más grande que el logo)

                // Sombra (círculo gris oscuro desplazado)
                doc.setFillColor(0, 40, 25); // Verde muy oscuro para sombra
                doc.circle(logoCenterX + 1, logoCenterY + 1, circleRadius, 'F');

                // Círculo blanco de fondo
                doc.setFillColor(255, 255, 255);
                doc.circle(logoCenterX, logoCenterY, circleRadius, 'F');

                // Agregar logo centrado
                doc.addImage(logoBase64, 'PNG', 12, 5, logoSize, logoSize);
            } catch (e) {
                // Fallback: solo texto
                doc.setTextColor(255, 255, 255);
                doc.setFontSize(10);
                doc.setFont('helvetica', 'bold');
                doc.text('INKA CORP', 15, 22);
            }
        }

        // Título principal
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(18);
        doc.setFont('helvetica', 'bold');
        doc.text('SOLICITUD DE CRÉDITO', 55, 20);

        // Número de solicitud
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text(`Solicitud #${solicitud.solicitudid}`, 55, 30);

        // Línea decorativa dorada
        doc.setDrawColor(...colors.gold);
        doc.setLineWidth(2);
        doc.line(margin, 45, pageWidth - margin, 45);

        let yPosition = 55;

        // DESCARGO DE RESPONSABILIDAD
        const descargoTexto = [
            `Yo, ${nombreSocio.toUpperCase()}, por medio del presente documento autorizo expresamente a INKA CORP a:`,
            '',
            '• Tomar esta solicitud como una autorización formal para la revisión y verificación de mis datos personales.',
            '• Realizar consultas en centrales de riesgo, buró de crédito y demás entidades financieras.',
            '• Verificar la información laboral, referencias personales y familiares proporcionadas.',
            '• Procesar y almacenar mis datos personales conforme a las políticas de privacidad vigentes.',
            '',
            'DECLARO BAJO LA GRAVEDAD DEL JURAMENTO que toda la información proporcionada es VERAZ, COMPLETA Y ACTUALIZADA.',
            '',
            'Esta autorización se otorga de manera libre, voluntaria e informada.'
        ];

        // Calcular altura del descargo
        let descargoHeight = 12;
        descargoTexto.forEach(linea => {
            if (linea === '') {
                descargoHeight += 3;
            } else {
                const lines = doc.splitTextToSize(linea, contentWidth - 4);
                descargoHeight += lines.length * 4;
            }
        });
        descargoHeight += 10;

        if (yPosition + descargoHeight > pageHeight - 50) {
            doc.addPage();
            yPosition = 20;
        }

        // Renderizar descargo
        doc.setFillColor(...colors.tertiary);
        doc.rect(margin, yPosition, contentWidth, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text('DESCARGO DE RESPONSABILIDAD Y AUTORIZACIÓN', margin + 3, yPosition + 5.5);

        yPosition += 12;

        doc.setTextColor(...colors.textDark);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');

        descargoTexto.forEach((linea) => {
            if (linea === '') {
                yPosition += 3;
            } else {
                const lines = doc.splitTextToSize(linea, contentWidth - 4);
                lines.forEach(line => {
                    doc.text(line, margin + 2, yPosition);
                    yPosition += 4;
                });
            }
        });

        yPosition += 10;

        // Función helper para agregar secciones
        const addSection = (title, data, startY) => {
            let y = startY;

            const titleHeight = 12;
            let contentHeight = 0;

            Object.entries(data).forEach(([key, value]) => {
                if (value && value !== 'No especificado') {
                    const valueText = String(value);
                    const maxWidth = contentWidth - 60;
                    const lines = doc.splitTextToSize(valueText, maxWidth);
                    contentHeight += lines.length * 4 + 2;
                }
            });

            const totalSectionHeight = titleHeight + contentHeight + 10;

            if (y + totalSectionHeight > pageHeight - 50) {
                doc.addPage();
                y = 20;
            }

            doc.setFillColor(...colors.secondary);
            doc.rect(margin, y, contentWidth, 8, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(11);
            doc.setFont('helvetica', 'bold');
            doc.text(title, margin + 3, y + 5.5);

            y += 12;

            doc.setTextColor(...colors.textDark);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'normal');

            Object.entries(data).forEach(([key, value], index) => {
                if (value && value !== 'No especificado') {
                    if (index % 2 === 0) {
                        doc.setFillColor(...colors.lightGray);
                        doc.rect(margin, y - 2, contentWidth, 6, 'F');
                    }

                    doc.setFont('helvetica', 'bold');
                    doc.text(`${key}:`, margin + 2, y + 2);
                    doc.setFont('helvetica', 'normal');

                    const valueText = String(value);
                    const maxWidth = contentWidth - 60;
                    const lines = doc.splitTextToSize(valueText, maxWidth);
                    doc.text(lines, margin + 55, y + 2);

                    y += lines.length * 4 + 2;
                }
            });

            return y + 5;
        };

        // Datos personales
        const personalData = {
            'Nombre Completo': solicitud.nombresocio || 'No especificado',
            'Cédula': solicitud.cedulasocio || 'No especificado',
            'Estado Civil': solicitud.estadocivil || 'No especificado',
            'Dirección': solicitud.direccionsocio || 'No especificado',
            'País de Residencia': solicitud.paisresidencia || 'No especificado',
            'WhatsApp': solicitud.whatsappsocio || 'No especificado'
        };

        yPosition = addSection('DATOS PERSONALES', personalData, yPosition);

        // Información familiar/referencias
        const familiarData = {
            'Nombre del Cónyuge': solicitud.nombreconyuge || 'No especificado',
            'País Residencia Cónyuge': solicitud.paisresidenciaconyuge || 'No especificado',
            'WhatsApp Cónyuge': solicitud.whatsappconyuge || 'No especificado',
            'Nombre de Referencia': solicitud.nombrereferencia || 'No especificado',
            'WhatsApp Referencia': solicitud.whatsappreferencia || 'No especificado'
        };

        yPosition = addSection('INFORMACIÓN FAMILIAR Y REFERENCIAS', familiarData, yPosition);

        // Datos del crédito
        const formattedDate = formatSolicitudDate(solicitud.solicitudid).replace(/<[^>]*>/g, ' ').trim();
        const creditoData = {
            'Fecha de Solicitud': formattedDate,
            'Monto Solicitado': solicitud.monto ?
                `$${(typeof solicitud.monto === 'number' ? solicitud.monto : parseFloat(solicitud.monto)).toLocaleString()}` :
                'No especificado',
            'Bien como Garantía': solicitud.bien || 'No especificado',
            'Estado de la Solicitud': solicitud.estado || 'PENDIENTE'
        };

        yPosition = addSection('INFORMACIÓN DEL CRÉDITO', creditoData, yPosition);

        // Cargar imágenes de documentos
        const documentosImagenes = [];
        const documentFields = [
            { field: 'fotoidentidad', title: 'Foto de Identidad' },
            { field: 'fotoconid', title: 'Foto con ID' },
            { field: 'fotodireccion', title: 'Foto de Dirección' },
            { field: 'fotofirma', title: 'Foto de Firma' },
            { field: 'fotoidentidadconyuge', title: 'Foto ID Cónyuge' },
            { field: 'fotofirmaconyuge', title: 'Foto Firma Cónyuge' },
            { field: 'fotoidentidadreferencia', title: 'Foto ID Referencia' },
            { field: 'fotobien', title: 'Foto del Bien' }
        ];

        for (const docField of documentFields) {
            if (solicitud[docField.field]) {
                const imageBase64 = await loadImageAsBase64(solicitud[docField.field]);
                if (imageBase64) {
                    documentosImagenes.push({
                        title: docField.title,
                        data: imageBase64
                    });
                }
            }
        }

        // Agregar sección de documentos si hay imágenes
        if (documentosImagenes.length > 0) {
            if (yPosition + 60 > pageHeight - 50) {
                doc.addPage();
                yPosition = 20;
            }

            doc.setFillColor(...colors.secondary);
            doc.rect(margin, yPosition, contentWidth, 8, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(11);
            doc.setFont('helvetica', 'bold');
            doc.text('DOCUMENTOS ADJUNTOS', margin + 3, yPosition + 5.5);

            yPosition += 15;

            const columnWidth = (contentWidth - 10) / 2;
            let currentColumn = 0;
            let leftColumnY = yPosition;
            let rightColumnY = yPosition;

            for (let i = 0; i < documentosImagenes.length; i++) {
                const documento = documentosImagenes[i];
                const isLeftColumn = currentColumn === 0;
                const xPosition = isLeftColumn ? margin : margin + columnWidth + 10;
                const currentY = isLeftColumn ? leftColumnY : rightColumnY;

                const imageHeight = 50;
                const totalItemHeight = imageHeight + 12;

                if (currentY + totalItemHeight > pageHeight - 50) {
                    doc.addPage();
                    yPosition = 20;
                    leftColumnY = yPosition;
                    rightColumnY = yPosition;
                    currentColumn = 0;
                    i--;
                    continue;
                }

                doc.setTextColor(...colors.textDark);
                doc.setFontSize(9);
                doc.setFont('helvetica', 'bold');
                doc.text(documento.title, xPosition, currentY);

                try {
                    doc.addImage(documento.data, 'JPEG', xPosition, currentY + 3, columnWidth - 5, imageHeight);

                    if (isLeftColumn) {
                        leftColumnY += totalItemHeight;
                    } else {
                        rightColumnY += totalItemHeight;
                    }
                } catch (e) {
                    console.error(`Error adding image ${documento.title}:`, e);
                }

                currentColumn = (currentColumn + 1) % 2;
            }

            yPosition = Math.max(leftColumnY, rightColumnY) + 10;
        }

        // FIRMA ELECTRÓNICA
        const firmaHeight = 40;
        if (yPosition + firmaHeight > pageHeight - 50) {
            doc.addPage();
            yPosition = 20;
        }

        // Extraer fecha de la solicitud desde solicitudid
        let fechaSolicitud = new Date();
        const idStr = String(solicitud.solicitudid);

        // Detectar formato YYYYMMDDHHMMSS (14+ dígitos que empiezan con "202")
        const datePattern = idStr.match(/^(202\d)(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})/);
        if (datePattern) {
            const [, year, month, day, hour, minute, second] = datePattern;
            fechaSolicitud = new Date(
                parseInt(year),
                parseInt(month) - 1,
                parseInt(day),
                parseInt(hour),
                parseInt(minute),
                parseInt(second)
            );
        } else if (idStr.length >= 13 && !isNaN(parseInt(idStr))) {
            // Timestamp en milisegundos
            fechaSolicitud = new Date(parseInt(idStr));
        }

        const fechaFormateada = fechaSolicitud.toLocaleDateString('es-ES', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        const textoQR = `FIRMADO ELECTRONICAMENTE POR:\n${nombreSocio.toUpperCase()}\nFecha de Solicitud: ${fechaFormateada}`;

        // Crear QR usando QRious
        const qr = new QRious({
            value: textoQR,
            size: 200,
            background: 'white',
            foreground: '#0B4E32'
        });

        const qrDataURL = qr.toDataURL();

        // Obtener datos del asesor (usuario actual)
        const asesor = getCurrentUser() || { nombre: 'Asesor de Crédito', cedula: '' };
        const nombreAsesor = asesor.nombre || 'Asesor de Crédito';
        const cedulaAsesor = asesor.cedula || '';

        // Título de la sección de firma
        doc.setFillColor(...colors.gold);
        doc.rect(margin, yPosition, contentWidth, 8, 'F');
        doc.setTextColor(...colors.primary);
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.text('FIRMA ELECTRÓNICA Y CONSTANCIA', margin + 3, yPosition + 5.5);

        yPosition += 15;

        // Agregar QR
        try {
            const qrSize = 25;
            const qrX = (pageWidth - qrSize) / 2;
            doc.addImage(qrDataURL, 'PNG', qrX, yPosition, qrSize, qrSize);

            yPosition += qrSize + 5;

            doc.setTextColor(...colors.textDark);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');

            const firmaLines = [
                'FIRMADO ELECTRÓNICAMENTE POR:',
                nombreSocio.toUpperCase(),
                'Fecha de Solicitud: ' + fechaFormateada
            ];

            firmaLines.forEach(line => {
                const textWidth = doc.getTextWidth(line);
                const textX = (pageWidth - textWidth) / 2;
                doc.text(line, textX, yPosition);
                yPosition += 4;
            });
        } catch (e) {
            console.error('Error adding QR signature:', e);
        }

        // Verificar espacio para el texto legal y firmas
        yPosition += 10;
        if (yPosition + 80 > pageHeight - 50) {
            doc.addPage();
            yPosition = 20;
        }

        // Texto legal / Constancia
        doc.setFillColor(...colors.tertiary);
        doc.rect(margin, yPosition, contentWidth, 8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text('CONSTANCIA DE VERACIDAD', margin + 3, yPosition + 5.5);

        yPosition += 12;

        const textoLegal = [
            'Para constancia de la veracidad de la información contenida en esta solicitud, el SOCIO suscribe',
            'el presente documento de manera libre y voluntaria, declarando que todos los datos proporcionados',
            'son verídicos, completos y de procedencia lícita.',
            '',
            'El ASESOR DE CRÉDITO designado certifica haber verificado la identidad del solicitante y da fe de',
            'que la información ha sido proporcionada directamente por el socio, quien manifiesta pleno',
            'conocimiento y aceptación de los términos y condiciones del crédito solicitado.'
        ];

        doc.setTextColor(...colors.textDark);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');

        textoLegal.forEach(linea => {
            if (linea === '') {
                yPosition += 3;
            } else {
                doc.text(linea, margin + 2, yPosition);
                yPosition += 4;
            }
        });

        yPosition += 15;

        // Determinar si necesita firma del cónyuge
        const estadoCivil = (solicitud.estadocivil || '').toUpperCase();
        const requiereFirmaConyuge = estadoCivil.includes('CASADO') || estadoCivil.includes('UNIÓN LIBRE') || estadoCivil.includes('UNION LIBRE');

        // Espacios para firmas
        const firmaWidth = (contentWidth - 20) / 2;
        const firmaLeftX = margin;
        const firmaRightX = margin + firmaWidth + 20;
        const firmaCenterX = margin + (contentWidth - firmaWidth) / 2;

        doc.setDrawColor(...colors.primary);
        doc.setLineWidth(0.5);

        if (requiereFirmaConyuge) {
            // LAYOUT CON CÓNYUGE: Socio (izq), Cónyuge (der), Asesor (centro abajo)

            // Primera fila: Socio y Cónyuge
            doc.line(firmaLeftX, yPosition, firmaLeftX + firmaWidth, yPosition);
            doc.line(firmaRightX, yPosition, firmaRightX + firmaWidth, yPosition);

            const primeraFilaY = yPosition + 5;

            // Firma del socio
            doc.setTextColor(...colors.textDark);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('FIRMA DEL SOCIO', firmaLeftX + firmaWidth / 2, primeraFilaY, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.text(nombreSocio.toUpperCase(), firmaLeftX + firmaWidth / 2, primeraFilaY + 4, { align: 'center' });
            doc.setFontSize(8);
            doc.text(`C.I.: ${solicitud.cedulasocio || ''}`, firmaLeftX + firmaWidth / 2, primeraFilaY + 8, { align: 'center' });

            // Firma del cónyuge
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('FIRMA DEL CÓNYUGE', firmaRightX + firmaWidth / 2, primeraFilaY, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            const nombreConyuge = (solicitud.nombreconyuge || 'CÓNYUGE').toUpperCase();
            doc.text(nombreConyuge, firmaRightX + firmaWidth / 2, primeraFilaY + 4, { align: 'center' });
            doc.setFontSize(8);
            doc.text(`C.I.: ${solicitud.cedulaconyuge || ''}`, firmaRightX + firmaWidth / 2, primeraFilaY + 8, { align: 'center' });

            // Segunda fila: Asesor centrado
            yPosition += 30;

            // Verificar espacio
            if (yPosition + 20 > pageHeight - 50) {
                doc.addPage();
                yPosition = 20;
            }

            doc.setLineWidth(0.5);
            doc.line(firmaCenterX, yPosition, firmaCenterX + firmaWidth, yPosition);

            const segundaFilaY = yPosition + 5;

            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('ASESOR DE CRÉDITO', firmaCenterX + firmaWidth / 2, segundaFilaY, { align: 'center' });
            doc.setFont('helvetica', 'normal');
            doc.text(nombreAsesor.toUpperCase(), firmaCenterX + firmaWidth / 2, segundaFilaY + 4, { align: 'center' });
            doc.setFontSize(8);
            doc.text(`C.I.: ${cedulaAsesor}`, firmaCenterX + firmaWidth / 2, segundaFilaY + 8, { align: 'center' });

            yPosition += 20;

        } else {
            // LAYOUT SIN CÓNYUGE: Socio (izq), Asesor (der)

            // Línea de firma del socio
            doc.line(firmaLeftX, yPosition, firmaLeftX + firmaWidth, yPosition);

            // Línea de firma del asesor
            doc.line(firmaRightX, yPosition, firmaRightX + firmaWidth, yPosition);

            yPosition += 5;

            // Etiquetas de firma
            doc.setTextColor(...colors.textDark);
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');

            // Firma del socio
            doc.text('FIRMA DEL SOCIO', firmaLeftX + firmaWidth / 2, yPosition, { align: 'center' });
            yPosition += 4;
            doc.setFont('helvetica', 'normal');
            doc.text(nombreSocio.toUpperCase(), firmaLeftX + firmaWidth / 2, yPosition, { align: 'center' });
            yPosition += 4;
            doc.setFontSize(8);
            doc.text(`C.I.: ${solicitud.cedulasocio || ''}`, firmaLeftX + firmaWidth / 2, yPosition, { align: 'center' });

            // Volver a la posición Y de la etiqueta del asesor
            yPosition -= 8;

            // Firma del asesor
            doc.setFontSize(9);
            doc.setFont('helvetica', 'bold');
            doc.text('ASESOR DE CRÉDITO', firmaRightX + firmaWidth / 2, yPosition, { align: 'center' });
            yPosition += 4;
            doc.setFont('helvetica', 'normal');
            doc.text(nombreAsesor.toUpperCase(), firmaRightX + firmaWidth / 2, yPosition, { align: 'center' });
            yPosition += 4;
            doc.setFontSize(8);
            doc.text(`C.I.: ${cedulaAsesor}`, firmaRightX + firmaWidth / 2, yPosition, { align: 'center' });

            yPosition += 10;
        }

        // Footer en todas las páginas
        const totalPages = doc.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
            doc.setPage(i);
            const footerY = pageHeight - 25;
            doc.setFillColor(...colors.tertiary);
            doc.rect(0, footerY, pageWidth, 25, 'F');

            doc.setTextColor(255, 255, 255);
            doc.setFontSize(8);
            doc.setFont('helvetica', 'normal');
            doc.text('INKA CORP - Sistema de Gestión de Solicitudes', margin, footerY + 8);
            doc.text(`Generado el: ${new Date().toLocaleDateString('es-ES')} a las ${new Date().toLocaleTimeString('es-ES')}`, margin, footerY + 15);

            doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin - 20, footerY + 8);
        }

        // Guardar el PDF
        const fileName = `Solicitud_${solicitud.solicitudid}_${solicitud.nombresocio?.replace(/\s+/g, '_') || 'Cliente'}.pdf`;
        doc.save(fileName);

    } catch (error) {
        console.error('Error generating PDF:', error);
        throw error;
    }
}

// ==========================================
// CONCEDER CRÉDITO
// ==========================================

// Variable para almacenar los datos calculados del crédito
let creditoCalculado = null;
let socioEncontrado = null;

// Configurar botón de conceder crédito
function setupConcederCreditoButton() {
    const btnConceder = document.getElementById('btn-conceder-credito');
    if (btnConceder) {
        btnConceder.onclick = () => {
            if (currentViewingSolicitud) {
                closeModal('ver-solicitud-modal');
                openConcederCreditoModal(currentViewingSolicitud);
            }
        };
    }
}

// Mostrar u ocultar botón según estado
function updateConcederCreditoButtonVisibility(solicitud) {
    const btnConceder = document.getElementById('btn-conceder-credito');
    if (btnConceder) {
        // Solo mostrar si está APROBADA y el usuario es admin
        const canConceder = solicitud.estado === 'APROBADA' && isAdmin();
        btnConceder.style.display = canConceder ? 'inline-flex' : 'none';
    }
}

// Abrir modal de conceder crédito
async function openConcederCreditoModal(solicitud) {
    creditoCalculado = null;
    socioEncontrado = null;

    // Llenar datos del socio
    document.getElementById('credito-nombre-socio').textContent = solicitud.nombresocio || '-';
    document.getElementById('credito-cedula-socio').textContent = solicitud.cedulasocio || '-';
    document.getElementById('monto-solicitado').textContent = formatMoney(solicitud.monto || 0);
    document.getElementById('credito-capital').value = solicitud.monto || 10000;

    // Verificar si el socio ya existe
    const estadoSocioSpan = document.getElementById('credito-estado-socio');
    try {
        const supabase = window.getSupabaseClient();
        const { data: socioExistente, error } = await supabase
            .from('ic_socios')
            .select('*')
            .eq('cedula', solicitud.cedulasocio)
            .single();

        if (socioExistente && !error) {
            socioEncontrado = socioExistente;
            estadoSocioSpan.textContent = 'YA EXISTE';
            estadoSocioSpan.className = 'badge badge-aprobada';
        } else {
            socioEncontrado = null;
            estadoSocioSpan.textContent = 'NUEVO (se creará)';
            estadoSocioSpan.className = 'badge badge-pendiente';
        }
    } catch (err) {
        console.error('Error verificando socio:', err);
        estadoSocioSpan.textContent = 'Error verificando';
        estadoSocioSpan.className = 'badge badge-anulada';
    }

    // Establecer fecha de hoy
    document.getElementById('credito-fecha-desembolso').valueAsDate = new Date();

    // Resetear cálculos
    resetCalculos();

    // Deshabilitar botón confirmar
    document.getElementById('btn-confirmar-credito').disabled = true;

    // Configurar eventos
    setupCreditoFormEvents();

    // Abrir modal
    const modal = document.getElementById('conceder-credito-modal');
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    // Configurar cierre de modal
    setupModalCloseHandlers('conceder-credito-modal');
}

// Configurar eventos del formulario
function setupCreditoFormEvents() {
    const btnCalcular = document.getElementById('btn-calcular-credito');
    if (btnCalcular) {
        btnCalcular.onclick = () => calcularCredito();
    }

    const btnConfirmar = document.getElementById('btn-confirmar-credito');
    if (btnConfirmar) {
        btnConfirmar.onclick = () => confirmarCredito();
    }
}

// Resetear cálculos
function resetCalculos() {
    creditoCalculado = null;
    document.getElementById('calc-gastos').textContent = '$0.00';
    document.getElementById('calc-intereses').textContent = '$0.00';
    document.getElementById('calc-dias').textContent = '0';
    document.getElementById('calc-cuota').textContent = '$0.00';
    document.getElementById('calc-ahorro').textContent = '$0.00';
    document.getElementById('calc-cuota-total').textContent = '$0.00';
    document.getElementById('calc-ahorro-total').textContent = '$0.00';
    document.getElementById('btn-confirmar-credito').disabled = true;
}

// Calcular crédito (misma lógica que la calculadora)
function calcularCredito() {
    const capital = parseFloat(document.getElementById('credito-capital').value);
    const interesMensual = parseFloat(document.getElementById('credito-interes').value) / 100;
    const plazo = parseInt(document.getElementById('credito-plazo').value);
    const diaPago = parseInt(document.getElementById('credito-dia-pago').value);
    const fechaDesembolso = new Date(document.getElementById('credito-fecha-desembolso').value);

    // Validaciones
    if (isNaN(capital) || capital <= 0) {
        alert('Por favor ingrese un capital válido');
        return;
    }

    if (isNaN(fechaDesembolso.getTime())) {
        alert('Por favor ingrese una fecha de desembolso válida');
        return;
    }

    // 1. Calcular gastos administrativos (porcentaje fijo sobre capital)
    let gastosAdministrativos;
    if (capital < 5000) {
        gastosAdministrativos = capital * 0.038; // 3.8%
    } else if (capital < 20000) {
        gastosAdministrativos = capital * 0.023; // 2.3%
    } else {
        gastosAdministrativos = capital * 0.018; // 1.8%
    }

    const capitalBase = capital;

    // 2. Calcular fecha base
    const fechaBase = new Date(fechaDesembolso.getTime());
    if (fechaDesembolso.getDate() <= diaPago + 2) {
        fechaBase.setDate(diaPago);
    } else {
        fechaBase.setMonth(fechaBase.getMonth() + 1);
        fechaBase.setDate(diaPago);
    }

    // Fecha de fin de crédito
    const finCredito = new Date(fechaBase.getTime());
    finCredito.setMonth(finCredito.getMonth() + plazo);

    // Días totales
    const unDiaEnMs = 1000 * 60 * 60 * 24;
    const diasTotales = Math.round((finCredito.getTime() - fechaDesembolso.getTime()) / unDiaEnMs);

    // Fecha del primer pago
    const fechaPrimerPago = new Date(fechaBase.getTime());
    fechaPrimerPago.setMonth(fechaPrimerPago.getMonth() + 1);

    // 3. Generar fechas de pago
    const fechasPago = [];
    for (let i = 0; i < plazo; i++) {
        const fechaPago = new Date(fechaPrimerPago.getTime());
        fechaPago.setMonth(fechaPrimerPago.getMonth() + i);
        fechasPago.push(fechaPago);
    }

    // 4. Calcular interés total
    const tasaAnual = interesMensual * 12;
    const tasaDiaria = tasaAnual / 365;
    const interesTotal = capitalBase * tasaDiaria * diasTotales;

    // 5. Total a pagar
    const totalAPagar = capitalBase + interesTotal + gastosAdministrativos;

    // 6. Cuota mensual base (redondeada hacia arriba)
    const cuotaCalculada = totalAPagar / plazo;
    const cuotaBase = Math.ceil(cuotaCalculada);

    // 7. Ahorro programado
    const ahorroProgramadoTotal = (capitalBase + interesTotal) * 0.10;
    const ahorroPorCuota = Math.ceil(ahorroProgramadoTotal / plazo);
    const cuotaConAhorro = cuotaBase + ahorroPorCuota;

    // 8. Generar tabla de amortización
    const amortizacion = [];
    let saldoCapital = capitalBase;
    let fechaAnterior = fechaDesembolso;

    const sumOfDigits = plazo * (plazo + 1) / 2;
    const gastosPorCuota = gastosAdministrativos / plazo;

    for (let i = 0; i < plazo; i++) {
        const fechaVencimiento = fechasPago[i];
        const diasPeriodo = Math.ceil((fechaVencimiento - fechaAnterior) / unDiaEnMs);

        const interesDelMes = (sumOfDigits > 0) ? interesTotal * ((plazo - i) / sumOfDigits) : 0;

        let capitalPeriodo = cuotaBase - interesDelMes - gastosPorCuota;
        let cuotaDeEsteMes = cuotaBase;

        if (i === plazo - 1) {
            capitalPeriodo = saldoCapital;
            cuotaDeEsteMes = capitalPeriodo + interesDelMes + gastosPorCuota;
        }

        saldoCapital -= capitalPeriodo;
        if (saldoCapital < 0.01) saldoCapital = 0;

        amortizacion.push({
            numero_cuota: i + 1,
            fecha_vencimiento: fechaVencimiento.toISOString().split('T')[0],
            dias_periodo: diasPeriodo,
            pago_capital: capitalPeriodo,
            pago_interes: interesDelMes,
            pago_gastos_admin: gastosPorCuota,
            cuota_base: cuotaDeEsteMes,
            ahorro_programado: ahorroPorCuota,
            cuota_total: cuotaDeEsteMes + ahorroPorCuota,
            saldo_capital: saldoCapital
        });

        fechaAnterior = fechaVencimiento;
    }

    // Guardar datos calculados
    creditoCalculado = {
        capital: capitalBase,
        gastos_administrativos: gastosAdministrativos,
        tasa_interes_mensual: interesMensual * 100,
        total_interes: interesTotal,
        total_dias: diasTotales,
        plazo: plazo,
        dia_pago: diaPago,
        cuota_base: cuotaBase,
        ahorro_programado_cuota: ahorroPorCuota,
        ahorro_programado_total: ahorroPorCuota * plazo,
        cuota_con_ahorro: cuotaConAhorro,
        fecha_desembolso: fechaDesembolso.toISOString().split('T')[0],
        fecha_base: fechaBase.toISOString().split('T')[0],
        fecha_primer_pago: fechaPrimerPago.toISOString().split('T')[0],
        fecha_fin_credito: finCredito.toISOString().split('T')[0],
        amortizacion: amortizacion
    };

    // Mostrar resultados
    document.getElementById('calc-gastos').textContent = formatMoney(gastosAdministrativos);
    document.getElementById('calc-intereses').textContent = formatMoney(interesTotal);
    document.getElementById('calc-dias').textContent = diasTotales;
    document.getElementById('calc-cuota').textContent = formatMoney(cuotaBase);
    document.getElementById('calc-ahorro').textContent = formatMoney(ahorroPorCuota);
    document.getElementById('calc-cuota-total').textContent = formatMoney(cuotaConAhorro);
    document.getElementById('calc-ahorro-total').textContent = formatMoney(ahorroPorCuota * plazo);

    // Habilitar botón confirmar
    document.getElementById('btn-confirmar-credito').disabled = false;
}

// Confirmar y crear crédito
async function confirmarCredito() {
    if (!creditoCalculado || !currentViewingSolicitud) {
        alert('Error: No hay datos calculados');
        return;
    }

    const btnConfirmar = document.getElementById('btn-confirmar-credito');
    btnConfirmar.disabled = true;
    btnConfirmar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Procesando...';

    try {
        const supabase = window.getSupabaseClient();
        const currentUser = getCurrentUser();

        // 1. Verificar/Crear socio
        let idSocio;
        if (socioEncontrado) {
            idSocio = socioEncontrado.idsocio;
        } else {
            // Crear nuevo socio
            const nuevoSocioId = 'SOC-' + Date.now().toString(36).toUpperCase();
            const { data: nuevoSocio, error: errorSocio } = await supabase
                .from('ic_socios')
                .insert({
                    idsocio: nuevoSocioId,
                    nombre: currentViewingSolicitud.nombresocio,
                    cedula: currentViewingSolicitud.cedulasocio,
                    domicilio: currentViewingSolicitud.direccionsocio,
                    fotoidentidad: currentViewingSolicitud.fotoidentidad,
                    fotodomicilio: currentViewingSolicitud.fotodireccion,
                    whatsapp: currentViewingSolicitud.whatsappsocio,
                    paisresidencia: currentViewingSolicitud.paisresidencia,
                    estadocivil: currentViewingSolicitud.estadocivil,
                    nombreconyuge: currentViewingSolicitud.nombreconyuge,
                    whatsappconyuge: currentViewingSolicitud.whatsappconyuge,
                    nombrereferencia: currentViewingSolicitud.nombrereferencia,
                    whatsappreferencia: currentViewingSolicitud.whatsappreferencia,
                    bien: currentViewingSolicitud.bien,
                    fotobien: currentViewingSolicitud.fotobien,
                    fotofirma: currentViewingSolicitud.fotofirma,
                    tipo: 'SOCIO',
                    calificacion: 'A'
                })
                .select()
                .single();

            if (errorSocio) throw errorSocio;
            idSocio = nuevoSocioId;
        }

        // 2. Generar código de crédito
        const codigoCredito = 'CRE-' + Date.now().toString(36).toUpperCase();

        // 3. Insertar crédito principal
        const { data: credito, error: errorCredito } = await supabase
            .from('ic_creditos')
            .insert({
                id_socio: idSocio,
                id_solicitud: currentViewingSolicitud.solicitudid,
                codigo_credito: codigoCredito,
                capital: creditoCalculado.capital,
                gastos_administrativos: creditoCalculado.gastos_administrativos,
                tasa_interes_mensual: creditoCalculado.tasa_interes_mensual,
                total_interes: creditoCalculado.total_interes,
                total_dias: creditoCalculado.total_dias,
                plazo: creditoCalculado.plazo,
                dia_pago: creditoCalculado.dia_pago,
                cuota_base: creditoCalculado.cuota_base,
                ahorro_programado_cuota: creditoCalculado.ahorro_programado_cuota,
                ahorro_programado_total: creditoCalculado.ahorro_programado_total,
                cuota_con_ahorro: creditoCalculado.cuota_con_ahorro,
                fecha_desembolso: creditoCalculado.fecha_desembolso,
                fecha_base: creditoCalculado.fecha_base,
                fecha_primer_pago: creditoCalculado.fecha_primer_pago,
                fecha_fin_credito: creditoCalculado.fecha_fin_credito,
                estado_credito: 'ACTIVO',
                cuotas_pagadas: 0,
                cuotas_en_mora: 0,
                documentos_generados: false,
                creado_por: currentUser?.id || null,
                observaciones: `Crédito otorgado desde solicitud ${currentViewingSolicitud.solicitudid}`
            })
            .select()
            .single();

        if (errorCredito) throw errorCredito;

        const idCredito = credito.id_credito;

        // 4. Insertar tabla de amortización
        const amortizacionRows = creditoCalculado.amortizacion.map(cuota => ({
            id_credito: idCredito,
            numero_cuota: cuota.numero_cuota,
            fecha_vencimiento: cuota.fecha_vencimiento,
            dias_periodo: cuota.dias_periodo,
            pago_capital: cuota.pago_capital,
            pago_interes: cuota.pago_interes,
            pago_gastos_admin: cuota.pago_gastos_admin,
            cuota_base: cuota.cuota_base,
            ahorro_programado: cuota.ahorro_programado,
            cuota_total: cuota.cuota_total,
            saldo_capital: cuota.saldo_capital,
            estado_cuota: 'PENDIENTE',
            requiere_cobro: true
        }));

        const { error: errorAmortizacion } = await supabase
            .from('ic_creditos_amortizacion')
            .insert(amortizacionRows);

        if (errorAmortizacion) throw errorAmortizacion;

        // 5. Insertar registros de ahorro programado
        const ahorroRows = creditoCalculado.amortizacion.map(cuota => ({
            id_credito: idCredito,
            numero_cuota: cuota.numero_cuota,
            monto: cuota.ahorro_programado,
            estado: 'PENDIENTE'
        }));

        const { error: errorAhorro } = await supabase
            .from('ic_creditos_ahorro')
            .insert(ahorroRows);

        if (errorAhorro) throw errorAhorro;

        // 6. Crear registro de documentos
        const { error: errorDocs } = await supabase
            .from('ic_creditos_documentos')
            .insert({
                id_credito: idCredito
            });

        if (errorDocs) throw errorDocs;

        // 7. Registrar en historial
        const { error: errorHistorial } = await supabase
            .from('ic_creditos_historial')
            .insert({
                id_credito: idCredito,
                estado_anterior: 'PENDIENTE',
                estado_nuevo: 'ACTIVO',
                usuario: currentUser?.id || null,
                motivo: 'Crédito concedido y activado'
            });

        if (errorHistorial) throw errorHistorial;

        // 8. Actualizar estado de la solicitud a COLOCADA
        const { error: errorSolicitud } = await supabase
            .from('ic_solicitud_de_credito')
            .update({ estado: 'COLOCADA' })
            .eq('solicitudid', currentViewingSolicitud.solicitudid);

        if (errorSolicitud) throw errorSolicitud;

        // Cerrar modal y mostrar éxito
        closeModal('conceder-credito-modal');
        alert(`✅ Crédito ${codigoCredito} creado exitosamente!\n\nCapital: ${formatMoney(creditoCalculado.capital)}\nCuota mensual: ${formatMoney(creditoCalculado.cuota_con_ahorro)}\nPlazo: ${creditoCalculado.plazo} meses`);

        // Recargar solicitudes
        loadSolicitudes();

    } catch (error) {
        console.error('Error al crear crédito:', error);
        alert('Error al crear el crédito: ' + (error.message || 'Error desconocido'));
    } finally {
        btnConfirmar.disabled = false;
        btnConfirmar.innerHTML = '<i class="fas fa-check"></i> Confirmar y Crear Crédito';
    }
}

// Función auxiliar para formatear dinero
function formatMoney(amount) {
    return '$' + parseFloat(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// Agregar llamada a setupConcederCreditoButton en viewSolicitud
// (Se hace al final para asegurar que el botón exista)
