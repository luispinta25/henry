## Nuevo módulo de CRÉDITOS – INKA CORP

### 1. Tabla CREDITOS
Representa el contrato principal del crédito.

- id_credito
- id_socio
- id_solicitud
- capital
- plazo
- interes
- cuota_mensual
- fecha_prestamo
- fecha_base
- dia_pago
- codigo_credito
- estado_credito
- contador_cuotas
- retraso
- documentos_generados

---

### 2. Tabla CREDITOS_DOCUMENTOS
Control documental del crédito.

- id_credito
- contrato_firmado
- pagare_firmado
- tabla_amortizacion_firmada
- garante_firmado

---

### 3. Tabla CREDITOS_GARANTE
Información del garante asociada al crédito.

- id_credito
- existe_garante
- nombre_garante
- cedula_garante
- domicilio_garante
- whatsapp_garante
- fotografia_garante
- firma_garante

---

### 4. Tabla DETALLE_CREDITO
Tabla de amortización y control de cuotas.

- id_detalle
- id_credito
- numero_cuota
- fecha_vencimiento
- pago_total
- pago_interes
- pago_principal
- saldo_capital
- balance
- estado_cuota

---

### 5. Tabla COBROS
Registro real de pagos realizados.

- id_cobro
- id_detalle
- fecha_pago
- monto_pagado
- comprobante_pago
- cobrado_por

---

### 6. Tabla COBROS_CONTROL
Banderas operativas y seguimiento.

- id_detalle
- cobrar
- recordatorio
- actualizado
- cobrado

---

### 7. Tabla CREDITOS_PRECANCELACION
Eventos de precancelación.

- id_precancelacion
- id_credito
- fecha_precancelacion
- capital_pendiente
- interes_perdonado
- monto_total_pagado
- observacion

---

### 8. Tabla CREDITOS_ESTADOS_HISTORIAL
Trazabilidad del crédito.

- id_historial
- id_credito
- estado_anterior
- estado_nuevo
- fecha_cambio
- usuario

---

## Relaciones clave

- SOCIOS 1 → N CREDITOS
- SOLICITUDES 1 → 0..1 CREDITOS
- CREDITOS 1 → N DETALLE_CREDITO
- DETALLE_CREDITO 1 → N COBROS
- CREDITOS 1 → 0..1 GARANTE
- CREDITOS 1 → N HISTORIAL_ESTADOS


## Tabla CREDITOS (ejemplo de datos)

| id_credito | id_socio | id_solicitud | capital | plazo | interes | cuota_mensual | fecha_prestamo | fecha_base | dia_pago | codigo_credito | estado_credito | contador_cuotas | retraso | documentos_generados |
|-----------|----------|--------------|---------|-------|---------|---------------|----------------|------------|----------|----------------|----------------|------------------|---------|----------------------|
| 847288bf  | ccda0964 | sol-001      | 10000   | 12    | 2.00    | 1061.00       | 2025-09-24     | 2025-10-10 | 10       | CRE-847288bf   | ACTIVO         | 12               | 0       | SI                   |
| 52e4aa0d  | 4b22fa30 | sol-002      | 6000    | 12    | 2.00    | 635.00        | 2025-09-29     | 2025-10-10 | 10       | CRE-52e4aa0d   | ACTIVO         | 12               | 1       | SI                   |

---

## Tabla CREDITOS_DOCUMENTOS (ejemplo de datos)

| id_credito | contrato_firmado | pagare_firmado | tabla_amortizacion_firmada | garante_firmado |
|-----------|------------------|----------------|-----------------------------|-----------------|
| 847288bf  | SI               | SI             | SI                          | NO              |
| 52e4aa0d  | SI               | SI             | NO                          | NO              |

---

## Tabla CREDITOS_GARANTE (ejemplo de datos)

| id_credito | existe_garante | nombre_garante        | cedula_garante | domicilio_garante | whatsapp_garante | fotografia_garante | firma_garante |
|-----------|----------------|-----------------------|----------------|-------------------|------------------|--------------------|---------------|
| 847288bf  | SI             | Juan Perez            | 0601234567     | Machachi          | 0987654321       | /fotos/jp.jpg      | /firmas/jp.png |
| 52e4aa0d  | NO             |                       |                |                   |                  |                    |               |

---

## Tabla DETALLE_CREDITO (ejemplo de datos)

| id_detalle | id_credito | numero_cuota | fecha_vencimiento | pago_total | pago_interes | pago_principal | saldo_capital | balance | estado_cuota |
|-----------|------------|--------------|-------------------|------------|--------------|----------------|---------------|---------|--------------|
| d001      | 847288bf   | 1            | 2025-10-15        | 1061.00    | 200.00       | 861.00         | 9139.00       | 9139.00 | PAGADO       |
| d002      | 847288bf   | 2            | 2025-11-15        | 1061.00    | 182.78       | 878.22         | 8260.78       | 8260.78 | PENDIENTE    |

---

## Tabla COBROS (ejemplo de datos)

| id_cobro | id_detalle | fecha_pago | monto_pagado | comprobante_pago                         | cobrado_por |
|---------|------------|------------|---------------|------------------------------------------|-------------|
| c001    | d001       | 2025-10-15 | 1061.00       | /comprobantes/c001.jpg                   | Klever      |
| c002    | d002       | 2025-11-15 | 1061.00       | /comprobantes/c002.jpg                   | Klever      |

---

## Tabla COBROS_CONTROL (ejemplo de datos)

| id_detalle | cobrar | recordatorio | actualizado | cobrado |
|------------|--------|--------------|-------------|---------|
| d001       | NO     | NO           | 1           | SI      |
| d002       | SI     | SI           | 1           | NO      |

---

## Tabla CREDITOS_PRECANCELACION (ejemplo de datos)

| id_precancelacion | id_credito | fecha_precancelacion | capital_pendiente | interes_perdonado | monto_total_pagado | observacion |
|------------------|------------|----------------------|-------------------|-------------------|--------------------|-------------|
| p001             | 847288bf   | 2025-12-01           | 5000.00           | 300.00            | 5000.00            | Pago anticipado |
| p002             | 52e4aa0d   | 2025-12-15           | 2000.00           | 120.00            | 2000.00            | Cierre anticipado |

---

## Tabla CREDITOS_ESTADOS_HISTORIAL (ejemplo de datos)

| id_historial | id_credito | estado_anterior | estado_nuevo | fecha_cambio | usuario |
|--------------|------------|-----------------|--------------|--------------|---------|
| h001         | 847288bf   | ACTIVO          | CANCELADO    | 2026-01-15   | Admin   |
| h002         | 52e4aa0d   | ACTIVO          | MOROSO       | 2025-11-20   | Sistema |
