/**
 * INKA CORP - Módulo de Socios
 * Gestión de socios del sistema - Vista de Tarjetas
 */

// ==========================================
// ESTADO DEL MÓDULO
// ==========================================
let allSocios = [];
let filteredSocios = [];
let selectedSocio = null;
let currentFilter = 'todos';

// ==========================================
// INICIALIZACIÓN
// ==========================================
async function initSociosModule() {
    console.log('Inicializando módulo de Socios...');

    // Configurar event listeners
    setupSociosEventListeners();

    // Cargar datos
    await loadSocios();
}

function setupSociosEventListeners() {
    // Búsqueda
    const searchInput = document.getElementById('search-socios');
    if (searchInput) {
        searchInput.addEventListener('input', debounce(() => {
            filterSocios();
        }, 300));
    }

    // Filtros de crédito
    const filterButtons = document.querySelectorAll('.filter-btn');
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remover active de todos
            filterButtons.forEach(b => b.classList.remove('active'));
            // Agregar active al actual
            btn.classList.add('active');
            // Actualizar filtro
            currentFilter = btn.dataset.filter;
            filterSocios();
        });
    });

    // Modal de detalles close handlers
    const modal = document.getElementById('socio-modal');
    if (modal) {
        modal.querySelectorAll('[data-close-modal]').forEach(el => {
            el.addEventListener('click', () => closeSocioModal());
        });
    }

    // Modal de opciones close handlers
    const optionsModal = document.getElementById('socio-options-modal');
    if (optionsModal) {
        optionsModal.querySelectorAll('[data-close-options]').forEach(el => {
            el.addEventListener('click', () => closeOptionsModal());
        });
    }

    // Cerrar con Escape
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            const modal = document.getElementById('socio-modal');
            const optionsModal = document.getElementById('socio-options-modal');

            if (!optionsModal?.classList.contains('hidden')) {
                closeOptionsModal();
            } else if (!modal?.classList.contains('hidden')) {
                closeSocioModal();
            }
        }
    });
}

// ==========================================
// CARGAR DATOS
// ==========================================
async function loadSocios() {
    const sociosGrid = document.getElementById('socios-grid');
    const emptyMessage = document.getElementById('socios-empty');
    const countText = document.getElementById('socios-count-text');

    try {
        const client = getSupabaseClient();

        // Solo admin puede ver socios según RLS
        if (!isAdmin()) {
            sociosGrid.innerHTML = `
                <div class="socios-loading">
                    <i class="fas fa-lock"></i>
                    <p>Acceso restringido. Solo administradores pueden ver esta información.</p>
                </div>
            `;
            countText.textContent = 'Acceso restringido';
            return;
        }

        // Intentar usar caché primero
        if (window.isCacheValid && window.isCacheValid('socios') && window.dataCache.socios.length > 0) {
            allSocios = window.dataCache.socios;
            filteredSocios = [...allSocios];
            renderSociosCards(filteredSocios);
            console.log('✓ Socios cargados desde caché');
            return;
        }

        // Cargar socios
        const { data: socios, error } = await client
            .from('ic_socios')
            .select('*')
            .order('nombre', { ascending: true });

        if (error) throw error;

        // Cargar créditos activos para saber qué socios tienen crédito
        const { data: creditos } = await client
            .from('ic_creditos')
            .select('id_socio, estado_credito')
            .in('estado_credito', ['ACTIVO', 'MOROSO']);

        // Crear set de socios con crédito activo
        const sociosConCredito = new Set(creditos?.map(c => c.id_socio) || []);

        // Agregar propiedad tiene_credito a cada socio
        allSocios = (socios || []).map(socio => ({
            ...socio,
            tiene_credito: sociosConCredito.has(socio.idsocio)
        }));

        filteredSocios = [...allSocios];

        // Guardar en caché global
        if (typeof window.dataCache !== 'undefined') {
            window.dataCache.socios = allSocios;
            window.dataCache.lastUpdate.socios = Date.now();
        }

        renderSociosCards(filteredSocios);

    } catch (error) {
        console.error('Error loading socios:', error);
        sociosGrid.innerHTML = `
            <div class="socios-loading">
                <i class="fas fa-exclamation-triangle" style="color: var(--error);"></i>
                <p style="color: var(--error-light);">Error al cargar los socios</p>
                <p style="color: var(--gray-500); font-size: 0.875rem;">${error.message}</p>
            </div>
        `;
    }
}

// ==========================================
// FILTRAR SOCIOS
// ==========================================
function filterSocios() {
    const searchTerm = (document.getElementById('search-socios')?.value || '').toLowerCase().trim();

    filteredSocios = allSocios.filter(socio => {
        // Filtro de búsqueda
        const matchesSearch = !searchTerm ||
            (socio.nombre || '').toLowerCase().includes(searchTerm) ||
            (socio.cedula || '').toLowerCase().includes(searchTerm) ||
            (socio.idsocio || '').toLowerCase().includes(searchTerm);

        // Filtro de crédito
        let matchesCredit = true;
        if (currentFilter === 'con-credito') {
            matchesCredit = socio.tiene_credito === true;
        } else if (currentFilter === 'sin-credito') {
            matchesCredit = socio.tiene_credito !== true;
        }

        return matchesSearch && matchesCredit;
    });

    renderSociosCards(filteredSocios);
}

// ==========================================
// RENDERIZAR TARJETAS
// ==========================================
function renderSociosCards(socios) {
    const sociosGrid = document.getElementById('socios-grid');
    const emptyMessage = document.getElementById('socios-empty');
    const countText = document.getElementById('socios-count-text');

    if (!socios || socios.length === 0) {
        sociosGrid.innerHTML = '';
        sociosGrid.style.display = 'none';
        emptyMessage.classList.remove('hidden');
        countText.textContent = 'No se encontraron socios';
        return;
    }

    sociosGrid.style.display = 'grid';
    emptyMessage.classList.add('hidden');

    // Actualizar contador
    const totalCount = allSocios.length;
    const filteredCount = socios.length;
    if (filteredCount === totalCount) {
        countText.textContent = `Mostrando ${filteredCount} socios`;
    } else {
        countText.textContent = `Mostrando ${filteredCount} de ${totalCount} socios`;
    }

    // Limitar a 100 tarjetas para rendimiento
    const displaySocios = socios.slice(0, 100);

    sociosGrid.innerHTML = displaySocios.map(socio => {
        const tieneCredito = socio.tiene_credito === true;
        const calificacion = socio.calificacion || 0;
        const cedula = socio.cedula || '-';
        const whatsapp = socio.whatsapp || '';

        return `
            <div class="socio-card" onclick="openSocioOptions('${socio.idsocio}')">
                <div class="socio-card-header">
                    <div class="socio-card-name">${socio.nombre || 'Sin nombre'}</div>
                </div>
                <div class="socio-card-content">
                    <div class="socio-card-info">
                        <div class="socio-info-item">
                            <i class="fas fa-id-card"></i>
                            <span>${cedula}</span>
                        </div>
                        ${whatsapp ? `
                            <a href="https://wa.me/${whatsapp}" target="_blank" class="socio-info-item whatsapp" onclick="event.stopPropagation();">
                                <i class="fab fa-whatsapp"></i>
                                <span>+${whatsapp}</span>
                            </a>
                        ` : `
                            <div class="socio-info-item">
                                <i class="fas fa-phone"></i>
                                <span>Sin teléfono</span>
                            </div>
                        `}
                    </div>
                    <div class="socio-card-rating">
                        <div class="rating-label">Calificación</div>
                        <div class="rating-value">${calificacion} <span>DE 5/5</span></div>
                    </div>
                </div>
                <div class="socio-card-footer">
                    <div class="credit-badge ${tieneCredito ? 'con-credito' : 'sin-credito'}">
                        <i class="fas ${tieneCredito ? 'fa-check-circle' : 'fa-times-circle'}"></i>
                        ${tieneCredito ? 'CON CRÉDITO' : 'SIN CRÉDITO'}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // Mostrar indicador si hay más resultados
    if (socios.length > 100) {
        sociosGrid.innerHTML += `
            <div class="socios-loading">
                <p>Mostrando 100 de ${socios.length} resultados. Use la búsqueda para filtrar.</p>
            </div>
        `;
    }
}

// ==========================================
// MODAL DE OPCIONES
// ==========================================
function openSocioOptions(idsocio) {
    const socio = allSocios.find(s => s.idsocio === idsocio);
    if (!socio) return;

    selectedSocio = socio;

    // Actualizar header del modal de opciones
    document.getElementById('options-socio-name').textContent = socio.nombre || 'Sin nombre';
    document.getElementById('options-socio-id').textContent = `ID: ${socio.idsocio || '---'}`;

    // Mostrar modal de opciones
    const optionsModal = document.getElementById('socio-options-modal');
    optionsModal.classList.remove('hidden');
}

function closeOptionsModal() {
    const optionsModal = document.getElementById('socio-options-modal');
    if (optionsModal) {
        optionsModal.classList.add('hidden');
    }
}

function openSocioDetails() {
    closeOptionsModal();

    if (!selectedSocio) return;

    const socio = selectedSocio;

    // Llenar campos del modal
    document.getElementById('modal-idsocio').value = socio.idsocio || '';
    document.getElementById('modal-nombre').value = socio.nombre || '';
    document.getElementById('modal-cedula').value = socio.cedula || '';
    document.getElementById('modal-whatsapp').value = socio.whatsapp || '';
    document.getElementById('modal-pais').value = socio.paisresidencia || '';
    document.getElementById('modal-estado-civil').value = socio.estadocivil || '';
    document.getElementById('modal-tipo').value = socio.tipo || '';
    document.getElementById('modal-calificacion').value = socio.calificacion || '';
    document.getElementById('modal-domicilio').value = socio.domicilio || '';

    // Referencia
    document.getElementById('modal-nombre-referencia').value = socio.nombrereferencia || '';
    document.getElementById('modal-whatsapp-referencia').value = socio.whatsappreferencia || '';

    // Bien
    document.getElementById('modal-bien').value = socio.bien || '';

    // Cónyuge (mostrar sección si hay datos)
    const conyugeSection = document.getElementById('conyuge-section');
    if (socio.nombreconyuge || socio.cedulaconyuge || socio.whatsappconyuge) {
        conyugeSection.classList.remove('hidden');
        document.getElementById('modal-nombre-conyuge').value = socio.nombreconyuge || '';
        document.getElementById('modal-cedula-conyuge').value = socio.cedulaconyuge || '';
        document.getElementById('modal-whatsapp-conyuge').value = socio.whatsappconyuge || '';
    } else {
        conyugeSection.classList.add('hidden');
    }

    // Mostrar modal
    const modal = document.getElementById('socio-modal');
    modal.classList.remove('hidden');
}

function closeSocioModal() {
    const modal = document.getElementById('socio-modal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// ==========================================
// GENERACIÓN DE FICHA PDF
// ==========================================
async function generateSocioPDF() {
    closeOptionsModal();

    if (!selectedSocio) {
        console.error('No hay socio seleccionado');
        return;
    }

    const socio = selectedSocio;
    const loadingOverlay = document.getElementById('pdf-loading');
    const loadingStatus = document.getElementById('pdf-loading-status');

    try {
        // Mostrar loading
        loadingOverlay.classList.remove('hidden');
        loadingStatus.textContent = 'Preparando información del socio...';

        // Inicializar jsPDF
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('p', 'mm', 'a4');

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 15;
        let yPos = margin;

        // Colores del branding
        const primaryColor = [11, 78, 50]; // #0B4E32
        const goldColor = [242, 187, 58]; // #F2BB3A
        const grayColor = [100, 100, 100];
        const whiteColor = [255, 255, 255];

        // ========== HEADER ==========
        loadingStatus.textContent = 'Generando encabezado...';

        // Rectángulo de fondo verde
        doc.setFillColor(...primaryColor);
        doc.rect(0, 0, pageWidth, 50, 'F');

        // Título
        doc.setTextColor(...whiteColor);
        doc.setFontSize(24);
        doc.setFont('helvetica', 'bold');
        doc.text('INKA CORP', pageWidth / 2, 20, { align: 'center' });

        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text('FICHA DEL SOCIO', pageWidth / 2, 30, { align: 'center' });

        // Fecha
        doc.setFontSize(8);
        const fecha = new Date().toLocaleDateString('es-EC', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
        doc.text(`Generado: ${fecha}`, pageWidth / 2, 42, { align: 'center' });

        yPos = 60;

        // ========== NOMBRE DEL SOCIO ==========
        doc.setFillColor(245, 245, 245);
        doc.rect(margin, yPos, pageWidth - margin * 2, 18, 'F');

        doc.setTextColor(...primaryColor);
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text(socio.nombre || 'Sin nombre', pageWidth / 2, yPos + 12, { align: 'center' });

        yPos += 25;

        // ========== DATOS PRINCIPALES ==========
        loadingStatus.textContent = 'Agregando datos del socio...';

        const addField = (label, value, x, y, width = 80) => {
            doc.setFontSize(8);
            doc.setTextColor(...grayColor);
            doc.setFont('helvetica', 'normal');
            doc.text(label, x, y);

            doc.setFontSize(10);
            doc.setTextColor(30, 30, 30);
            doc.setFont('helvetica', 'bold');
            doc.text(value || '-', x, y + 5);
        };

        const addSection = (title, y) => {
            doc.setFillColor(...primaryColor);
            doc.rect(margin, y, pageWidth - margin * 2, 8, 'F');
            doc.setTextColor(...whiteColor);
            doc.setFontSize(10);
            doc.setFont('helvetica', 'bold');
            doc.text(title, margin + 5, y + 5.5);
            return y + 12;
        };

        // Sección: Información Personal
        yPos = addSection('INFORMACIÓN PERSONAL', yPos);

        const col1 = margin + 5;
        const col2 = pageWidth / 2 + 5;

        addField('ID SOCIO', socio.idsocio, col1, yPos);
        addField('CÉDULA', socio.cedula, col2, yPos);
        yPos += 15;

        addField('WHATSAPP', socio.whatsapp ? `+${socio.whatsapp}` : '-', col1, yPos);
        addField('PAÍS DE RESIDENCIA', socio.paisresidencia, col2, yPos);
        yPos += 15;

        addField('ESTADO CIVIL', socio.estadocivil, col1, yPos);
        addField('TIPO', socio.tipo, col2, yPos);
        yPos += 15;

        addField('CALIFICACIÓN', `${socio.calificacion || 0} de 5`, col1, yPos);
        addField('ESTADO DE CRÉDITO', socio.tiene_credito ? 'CON CRÉDITO' : 'SIN CRÉDITO', col2, yPos);
        yPos += 15;

        // Domicilio (campo largo)
        doc.setFontSize(8);
        doc.setTextColor(...grayColor);
        doc.setFont('helvetica', 'normal');
        doc.text('DOMICILIO', col1, yPos);

        doc.setFontSize(10);
        doc.setTextColor(30, 30, 30);
        doc.setFont('helvetica', 'normal');
        const domicilioLines = doc.splitTextToSize(socio.domicilio || '-', pageWidth - margin * 2 - 10);
        doc.text(domicilioLines, col1, yPos + 5);
        yPos += 10 + (domicilioLines.length * 4);

        // Sección: Cónyuge (si existe)
        if (socio.nombreconyuge || socio.cedulaconyuge || socio.whatsappconyuge) {
            yPos += 5;
            yPos = addSection('INFORMACIÓN DEL CÓNYUGE', yPos);

            addField('NOMBRE', socio.nombreconyuge, col1, yPos);
            addField('CÉDULA', socio.cedulaconyuge, col2, yPos);
            yPos += 15;

            addField('WHATSAPP', socio.whatsappconyuge ? `+${socio.whatsappconyuge}` : '-', col1, yPos);
            yPos += 15;
        }

        // Sección: Referencia Personal
        yPos += 5;
        yPos = addSection('REFERENCIA PERSONAL', yPos);

        addField('NOMBRE', socio.nombrereferencia, col1, yPos);
        addField('WHATSAPP', socio.whatsappreferencia ? `+${socio.whatsappreferencia}` : '-', col2, yPos);
        yPos += 15;

        // Sección: Bienes
        if (socio.bien) {
            yPos += 5;
            yPos = addSection('BIENES', yPos);

            doc.setFontSize(10);
            doc.setTextColor(30, 30, 30);
            doc.setFont('helvetica', 'normal');
            const bienLines = doc.splitTextToSize(socio.bien || '-', pageWidth - margin * 2 - 10);
            doc.text(bienLines, col1, yPos);
            yPos += bienLines.length * 5;
        }

        // ========== FOTOS ==========
        loadingStatus.textContent = 'Cargando fotografías...';

        // Array de fotos del socio según campos de ic_socios
        const fotos = [
            { url: socio.fotoidentidad, label: 'Foto de Identidad' },
            { url: socio.fotodomicilio, label: 'Foto de Domicilio' },
            { url: socio.fotodocumentoconyuge, label: 'Documento Cónyuge' },
            { url: socio.fotobien, label: 'Foto del Bien' },
            { url: socio.fotofirma, label: 'Firma del Socio' },
            { url: socio.firmaconyuge, label: 'Firma del Cónyuge' }
        ].filter(f => f.url);

        if (fotos.length > 0) {
            // Nueva página para fotos si no hay espacio
            if (yPos > pageHeight - 100) {
                doc.addPage();
                yPos = margin;
            }

            yPos += 10;
            yPos = addSection('FOTOGRAFÍAS', yPos);

            const photoWidth = 80;
            const photoHeight = 60;
            let photoX = margin + 5;
            let photoY = yPos;
            let photosInRow = 0;

            for (const foto of fotos) {
                try {
                    loadingStatus.textContent = `Cargando: ${foto.label}...`;

                    // Cargar imagen desde URL
                    const imgData = await loadImageAsBase64(foto.url);

                    if (imgData) {
                        // Nueva fila si es necesario
                        if (photosInRow >= 2) {
                            photosInRow = 0;
                            photoX = margin + 5;
                            photoY += photoHeight + 15;

                            // Nueva página si no hay espacio
                            if (photoY > pageHeight - photoHeight - 20) {
                                doc.addPage();
                                photoY = margin;
                            }
                        }

                        // Dibujar imagen
                        doc.addImage(imgData, 'JPEG', photoX, photoY, photoWidth, photoHeight);

                        // Label de la foto
                        doc.setFontSize(8);
                        doc.setTextColor(...grayColor);
                        doc.text(foto.label, photoX + photoWidth / 2, photoY + photoHeight + 5, { align: 'center' });

                        photoX += photoWidth + 10;
                        photosInRow++;
                    }
                } catch (imgError) {
                    console.warn(`No se pudo cargar la imagen: ${foto.label}`, imgError);
                }
            }
        }

        // ========== PIE DE PÁGINA ==========
        loadingStatus.textContent = 'Finalizando documento...';

        const totalPages = doc.internal.getNumberOfPages();
        for (let i = 1; i <= totalPages; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(...grayColor);
            doc.text(
                `INKA CORP - Ficha del Socio | Página ${i} de ${totalPages}`,
                pageWidth / 2,
                pageHeight - 10,
                { align: 'center' }
            );
        }

        // Guardar PDF
        const fileName = `Ficha_${(socio.nombre || 'Socio').replace(/\s+/g, '_')}_${socio.cedula || 'NA'}.pdf`;
        doc.save(fileName);

        loadingStatus.textContent = '¡Ficha generada exitosamente!';
        setTimeout(() => {
            loadingOverlay.classList.add('hidden');
        }, 1000);

    } catch (error) {
        console.error('Error generando PDF:', error);
        loadingStatus.textContent = 'Error al generar la ficha';
        setTimeout(() => {
            loadingOverlay.classList.add('hidden');
            alert('Hubo un error al generar la ficha PDF. Por favor intente de nuevo.');
        }, 1500);
    }
}

// Función auxiliar para cargar imagen como base64
async function loadImageAsBase64(url) {
    if (!url) return null;

    try {
        const response = await fetch(url, { mode: 'cors' });
        const blob = await response.blob();

        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    } catch (error) {
        console.warn('Error cargando imagen:', error);
        return null;
    }
}

// Deprecated: viewSocio ahora es openSocioOptions
function viewSocio(idsocio) {
    openSocioOptions(idsocio);
}
