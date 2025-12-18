-- ============================================
-- MÓDULO DE CRÉDITOS - INKA CORP
-- Base de datos PostgreSQL (Supabase)
-- ============================================
-- Ejecutar en orden: Tablas → Índices → RLS
-- ============================================

-- ============================================
-- 1. TABLA PRINCIPAL: ic_creditos
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos (
    id_credito UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Referencias
    id_socio TEXT NOT NULL REFERENCES public.ic_socios(idsocio) ON DELETE RESTRICT,
    id_solicitud TEXT REFERENCES public.ic_solicitud_de_credito(solicitudid) ON DELETE SET NULL,
    
    -- Datos del crédito
    codigo_credito TEXT UNIQUE NOT NULL,
    capital DECIMAL(12,2) NOT NULL CHECK (capital > 0),
    gastos_administrativos DECIMAL(10,2) NOT NULL DEFAULT 0,
    capital_financiado DECIMAL(12,2) GENERATED ALWAYS AS (capital + gastos_administrativos) STORED,
    
    -- Tasas e intereses
    tasa_interes_mensual DECIMAL(5,2) NOT NULL CHECK (tasa_interes_mensual > 0),
    total_interes DECIMAL(12,2) NOT NULL DEFAULT 0,
    total_dias INTEGER NOT NULL DEFAULT 0,
    
    -- Plazos y pagos
    plazo INTEGER NOT NULL CHECK (plazo > 0),
    dia_pago INTEGER NOT NULL CHECK (dia_pago IN (10, 15, 20)),
    cuota_base DECIMAL(10,2) NOT NULL,
    
    -- Ahorro programado
    ahorro_programado_cuota DECIMAL(10,2) NOT NULL DEFAULT 0,
    ahorro_programado_total DECIMAL(12,2) NOT NULL DEFAULT 0,
    cuota_con_ahorro DECIMAL(10,2) NOT NULL,
    
    -- Fechas
    fecha_desembolso DATE NOT NULL,
    fecha_base DATE NOT NULL,
    fecha_primer_pago DATE NOT NULL,
    fecha_fin_credito DATE NOT NULL,
    
    -- Estado y control
    estado_credito TEXT NOT NULL DEFAULT 'PENDIENTE' 
        CHECK (estado_credito IN ('PENDIENTE', 'ACTIVO', 'MOROSO', 'CANCELADO', 'PRECANCELADO', 'RECHAZADO')),
    cuotas_pagadas INTEGER NOT NULL DEFAULT 0,
    cuotas_en_mora INTEGER NOT NULL DEFAULT 0,
    
    -- Documentos
    documentos_generados BOOLEAN NOT NULL DEFAULT FALSE,
    
    -- Auditoría
    creado_por UUID REFERENCES public.ic_users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ,
    
    -- Observaciones
    observaciones TEXT
);

-- Comentarios
COMMENT ON TABLE public.ic_creditos IS 'Tabla principal de créditos otorgados';
COMMENT ON COLUMN public.ic_creditos.dia_pago IS 'Solo permite 10, 15 o 20 de cada mes';
COMMENT ON COLUMN public.ic_creditos.capital_financiado IS 'Capital + gastos administrativos (calculado)';

-- ============================================
-- 2. TABLA: ic_creditos_amortizacion
-- (Detalle de cuotas / Tabla de amortización)
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos_amortizacion (
    id_detalle UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_credito UUID NOT NULL REFERENCES public.ic_creditos(id_credito) ON DELETE CASCADE,
    
    -- Datos de la cuota
    numero_cuota INTEGER NOT NULL CHECK (numero_cuota > 0),
    fecha_vencimiento DATE NOT NULL,
    dias_periodo INTEGER NOT NULL DEFAULT 30,
    
    -- Desglose de la cuota
    pago_capital DECIMAL(10,2) NOT NULL,
    pago_interes DECIMAL(10,2) NOT NULL,
    pago_gastos_admin DECIMAL(10,2) NOT NULL DEFAULT 0,
    cuota_base DECIMAL(10,2) NOT NULL,
    ahorro_programado DECIMAL(10,2) NOT NULL DEFAULT 0,
    cuota_total DECIMAL(10,2) NOT NULL,
    
    -- Saldos
    saldo_capital DECIMAL(12,2) NOT NULL,
    
    -- Estado de la cuota
    estado_cuota TEXT NOT NULL DEFAULT 'PENDIENTE' 
        CHECK (estado_cuota IN ('PENDIENTE', 'PAGADO', 'PARCIAL', 'VENCIDO', 'CONDONADO')),
    
    -- Control de cobro (fusionado de COBROS_CONTROL)
    requiere_cobro BOOLEAN NOT NULL DEFAULT TRUE,
    recordatorio_enviado BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_ultimo_recordatorio TIMESTAMPTZ,
    intentos_cobro INTEGER NOT NULL DEFAULT 0,
    
    -- Auditoría
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ,
    
    -- Restricción única
    UNIQUE (id_credito, numero_cuota)
);

COMMENT ON TABLE public.ic_creditos_amortizacion IS 'Tabla de amortización - detalle de cada cuota';

-- ============================================
-- 3. TABLA: ic_creditos_pagos
-- (Registro de pagos realizados)
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos_pagos (
    id_pago UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_detalle UUID NOT NULL REFERENCES public.ic_creditos_amortizacion(id_detalle) ON DELETE RESTRICT,
    id_credito UUID NOT NULL REFERENCES public.ic_creditos(id_credito) ON DELETE RESTRICT,
    
    -- Datos del pago
    fecha_pago DATE NOT NULL,
    monto_pagado DECIMAL(10,2) NOT NULL CHECK (monto_pagado > 0),
    
    -- Método y referencia
    metodo_pago TEXT NOT NULL DEFAULT 'EFECTIVO'
        CHECK (metodo_pago IN ('EFECTIVO', 'TRANSFERENCIA', 'DEPOSITO', 'CHEQUE', 'OTRO')),
    referencia_pago TEXT,
    comprobante_url TEXT,
    
    -- Auditoría
    cobrado_por UUID REFERENCES public.ic_users(id),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    observaciones TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.ic_creditos_pagos IS 'Registro de todos los pagos realizados';

-- ============================================
-- 4. TABLA: ic_creditos_garantes
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos_garantes (
    id_garante UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_credito UUID NOT NULL REFERENCES public.ic_creditos(id_credito) ON DELETE CASCADE,
    
    -- Datos del garante
    nombre_garante TEXT NOT NULL,
    cedula_garante TEXT NOT NULL,
    domicilio_garante TEXT,
    telefono_garante TEXT,
    whatsapp_garante TEXT,
    
    -- Documentos
    foto_cedula_url TEXT,
    foto_domicilio_url TEXT,
    firma_url TEXT,
    
    -- Estado
    documentos_completos BOOLEAN NOT NULL DEFAULT FALSE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ
);

COMMENT ON TABLE public.ic_creditos_garantes IS 'Garantes asociados a cada crédito (puede haber varios)';

-- ============================================
-- 5. TABLA: ic_creditos_documentos
-- (Control de documentación firmada)
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos_documentos (
    id_documento UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_credito UUID UNIQUE NOT NULL REFERENCES public.ic_creditos(id_credito) ON DELETE CASCADE,
    
    -- Estados de documentos
    contrato_generado BOOLEAN NOT NULL DEFAULT FALSE,
    contrato_firmado BOOLEAN NOT NULL DEFAULT FALSE,
    contrato_url TEXT,
    
    pagare_generado BOOLEAN NOT NULL DEFAULT FALSE,
    pagare_firmado BOOLEAN NOT NULL DEFAULT FALSE,
    pagare_url TEXT,
    
    tabla_amortizacion_generada BOOLEAN NOT NULL DEFAULT FALSE,
    tabla_amortizacion_firmada BOOLEAN NOT NULL DEFAULT FALSE,
    tabla_amortizacion_url TEXT,
    
    documento_garante_firmado BOOLEAN NOT NULL DEFAULT FALSE,
    documento_garante_url TEXT,
    
    -- Fechas
    fecha_firma_contrato DATE,
    fecha_firma_pagare DATE,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ
);

COMMENT ON TABLE public.ic_creditos_documentos IS 'Control de documentos generados y firmados del crédito';

-- ============================================
-- 6. TABLA: ic_creditos_ahorro
-- (Control detallado del ahorro programado)
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos_ahorro (
    id_ahorro UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_credito UUID NOT NULL REFERENCES public.ic_creditos(id_credito) ON DELETE CASCADE,
    id_detalle UUID REFERENCES public.ic_creditos_amortizacion(id_detalle) ON DELETE SET NULL,
    
    -- Datos del ahorro
    numero_cuota INTEGER NOT NULL,
    monto DECIMAL(10,2) NOT NULL,
    
    -- Estado
    estado TEXT NOT NULL DEFAULT 'PENDIENTE'
        CHECK (estado IN ('PENDIENTE', 'ACUMULADO', 'DEVUELTO', 'RETENIDO')),
    
    -- Devolución
    fecha_devolucion DATE,
    monto_devuelto DECIMAL(10,2),
    observacion TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ
);

COMMENT ON TABLE public.ic_creditos_ahorro IS 'Registro detallado del ahorro programado por cuota';

-- ============================================
-- 7. TABLA: ic_creditos_precancelacion
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos_precancelacion (
    id_precancelacion UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_credito UUID UNIQUE NOT NULL REFERENCES public.ic_creditos(id_credito) ON DELETE RESTRICT,
    
    -- Datos de precancelación
    fecha_precancelacion DATE NOT NULL,
    cuotas_pagadas INTEGER NOT NULL,
    cuotas_restantes INTEGER NOT NULL,
    
    -- Montos
    capital_pendiente DECIMAL(12,2) NOT NULL,
    dias_desde_ultima_cuota INTEGER NOT NULL DEFAULT 0,
    interes_proporcional DECIMAL(10,2) NOT NULL DEFAULT 0,
    interes_perdonado DECIMAL(10,2) NOT NULL DEFAULT 0,
    
    -- Ahorro
    ahorro_acumulado DECIMAL(10,2) NOT NULL DEFAULT 0,
    ahorro_devuelto DECIMAL(10,2) NOT NULL DEFAULT 0,
    
    -- Total
    monto_precancelacion DECIMAL(12,2) NOT NULL,
    
    -- Comprobante
    comprobante_url TEXT,
    
    -- Auditoría
    procesado_por UUID REFERENCES public.ic_users(id),
    observacion TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.ic_creditos_precancelacion IS 'Registro de precancelaciones de créditos';

-- ============================================
-- 8. TABLA: ic_creditos_historial
-- (Trazabilidad de cambios de estado)
-- ============================================
CREATE TABLE IF NOT EXISTS public.ic_creditos_historial (
    id_historial UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    id_credito UUID NOT NULL REFERENCES public.ic_creditos(id_credito) ON DELETE CASCADE,
    
    -- Cambio de estado
    estado_anterior TEXT NOT NULL,
    estado_nuevo TEXT NOT NULL,
    
    -- Auditoría
    fecha_cambio TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    usuario UUID REFERENCES public.ic_users(id),
    motivo TEXT,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.ic_creditos_historial IS 'Historial de cambios de estado del crédito';

-- ============================================
-- ÍNDICES PARA OPTIMIZACIÓN
-- ============================================

-- Índices en ic_creditos
CREATE INDEX IF NOT EXISTS idx_creditos_socio ON public.ic_creditos(id_socio);
CREATE INDEX IF NOT EXISTS idx_creditos_solicitud ON public.ic_creditos(id_solicitud);
CREATE INDEX IF NOT EXISTS idx_creditos_estado ON public.ic_creditos(estado_credito);
CREATE INDEX IF NOT EXISTS idx_creditos_codigo ON public.ic_creditos(codigo_credito);

-- Índices en ic_creditos_amortizacion
CREATE INDEX IF NOT EXISTS idx_amortizacion_credito ON public.ic_creditos_amortizacion(id_credito);
CREATE INDEX IF NOT EXISTS idx_amortizacion_vencimiento ON public.ic_creditos_amortizacion(fecha_vencimiento);
CREATE INDEX IF NOT EXISTS idx_amortizacion_estado ON public.ic_creditos_amortizacion(estado_cuota);

-- Índices en ic_creditos_pagos
CREATE INDEX IF NOT EXISTS idx_pagos_credito ON public.ic_creditos_pagos(id_credito);
CREATE INDEX IF NOT EXISTS idx_pagos_detalle ON public.ic_creditos_pagos(id_detalle);
CREATE INDEX IF NOT EXISTS idx_pagos_fecha ON public.ic_creditos_pagos(fecha_pago);

-- Índices en ic_creditos_historial
CREATE INDEX IF NOT EXISTS idx_historial_credito ON public.ic_creditos_historial(id_credito);

-- ============================================
-- TRIGGERS PARA updated_at
-- ============================================

-- Función para actualizar updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers
CREATE TRIGGER update_ic_creditos_updated_at
    BEFORE UPDATE ON public.ic_creditos
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_ic_creditos_amortizacion_updated_at
    BEFORE UPDATE ON public.ic_creditos_amortizacion
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_ic_creditos_garantes_updated_at
    BEFORE UPDATE ON public.ic_creditos_garantes
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_ic_creditos_documentos_updated_at
    BEFORE UPDATE ON public.ic_creditos_documentos
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_ic_creditos_ahorro_updated_at
    BEFORE UPDATE ON public.ic_creditos_ahorro
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================
-- HABILITAR ROW LEVEL SECURITY (RLS)
-- ============================================

-- Habilitar RLS en todas las tablas
ALTER TABLE public.ic_creditos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ic_creditos_amortizacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ic_creditos_pagos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ic_creditos_garantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ic_creditos_documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ic_creditos_ahorro ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ic_creditos_precancelacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ic_creditos_historial ENABLE ROW LEVEL SECURITY;

-- ============================================
-- POLÍTICAS RLS
-- Usuario autenticado puede: SELECT, INSERT, UPDATE
-- NO puede: DELETE
-- ============================================

-- =====================
-- ic_creditos
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver créditos"
    ON public.ic_creditos FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear créditos"
    ON public.ic_creditos FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Usuarios autenticados pueden actualizar créditos"
    ON public.ic_creditos FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- NO DELETE policy = No se puede eliminar

-- =====================
-- ic_creditos_amortizacion
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver amortización"
    ON public.ic_creditos_amortizacion FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear amortización"
    ON public.ic_creditos_amortizacion FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Usuarios autenticados pueden actualizar amortización"
    ON public.ic_creditos_amortizacion FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =====================
-- ic_creditos_pagos
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver pagos"
    ON public.ic_creditos_pagos FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear pagos"
    ON public.ic_creditos_pagos FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Usuarios autenticados pueden actualizar pagos"
    ON public.ic_creditos_pagos FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =====================
-- ic_creditos_garantes
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver garantes"
    ON public.ic_creditos_garantes FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear garantes"
    ON public.ic_creditos_garantes FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Usuarios autenticados pueden actualizar garantes"
    ON public.ic_creditos_garantes FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =====================
-- ic_creditos_documentos
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver documentos"
    ON public.ic_creditos_documentos FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear documentos"
    ON public.ic_creditos_documentos FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Usuarios autenticados pueden actualizar documentos"
    ON public.ic_creditos_documentos FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =====================
-- ic_creditos_ahorro
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver ahorro"
    ON public.ic_creditos_ahorro FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear ahorro"
    ON public.ic_creditos_ahorro FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Usuarios autenticados pueden actualizar ahorro"
    ON public.ic_creditos_ahorro FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =====================
-- ic_creditos_precancelacion
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver precancelaciones"
    ON public.ic_creditos_precancelacion FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear precancelaciones"
    ON public.ic_creditos_precancelacion FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Usuarios autenticados pueden actualizar precancelaciones"
    ON public.ic_creditos_precancelacion FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- =====================
-- ic_creditos_historial
-- =====================
CREATE POLICY "Usuarios autenticados pueden ver historial"
    ON public.ic_creditos_historial FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuarios autenticados pueden crear historial"
    ON public.ic_creditos_historial FOR INSERT
    TO authenticated
    WITH CHECK (true);

-- Historial no se actualiza, solo se agrega

-- ============================================
-- FUNCIÓN PARA GENERAR CÓDIGO DE CRÉDITO
-- ============================================
CREATE OR REPLACE FUNCTION public.generar_codigo_credito()
RETURNS TEXT AS $$
DECLARE
    nuevo_codigo TEXT;
    prefijo TEXT := 'CRE-';
    sufijo TEXT;
BEGIN
    sufijo := UPPER(SUBSTRING(gen_random_uuid()::TEXT FROM 1 FOR 8));
    nuevo_codigo := prefijo || sufijo;
    RETURN nuevo_codigo;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- VISTA: Resumen de créditos activos
-- ============================================
CREATE OR REPLACE VIEW public.v_creditos_resumen AS
SELECT 
    c.id_credito,
    c.codigo_credito,
    c.capital,
    c.cuota_con_ahorro,
    c.plazo,
    c.cuotas_pagadas,
    c.estado_credito,
    c.fecha_desembolso,
    c.fecha_fin_credito,
    s.nombre as nombre_socio,
    s.cedula as cedula_socio,
    s.whatsapp,
    (c.ahorro_programado_cuota * c.cuotas_pagadas) as ahorro_acumulado,
    (SELECT COUNT(*) FROM public.ic_creditos_amortizacion a 
     WHERE a.id_credito = c.id_credito 
     AND a.estado_cuota = 'VENCIDO') as cuotas_vencidas
FROM public.ic_creditos c
JOIN public.ic_socios s ON c.id_socio = s.idsocio;

-- ============================================
-- FIN DEL SCRIPT
-- ============================================

-- Verificación
SELECT 'Tablas de créditos creadas exitosamente' as mensaje;
