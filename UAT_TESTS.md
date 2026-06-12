# PitchUp — Documento de Pruebas UAT

**Versión**: 1.0  
**Fecha**: 2026-06-11  
**Entorno**: Desarrollo local (backend :3001 + Expo Go 54 en iPhone)  
**Cuentas de prueba**:
- Admin: `admin@pitchup.app`
- Jugador: `player1@test.com` … `player25@test.com`

---

## Configuración previa

| Paso | Acción | Resultado esperado |
|------|--------|-------------------|
| 1 | `cd backend && npm run dev` | API arranca en puerto 3001 |
| 2 | `cd mobile && npx expo start` | QR disponible para escanear |
| 3 | Escanear QR con Expo Go en iPhone | App carga pantalla de bienvenida |
| 4 | Para Stripe real: `stripe listen --forward-to localhost:3001/payments/webhook` | Webhook activo, copiar `STRIPE_WEBHOOK_SECRET` a `.env` |

---

## MÓDULO 1 — Autenticación

### UAT-1.1 Login con cuenta normal
**Pasos**: Introducir `player1@test.com` → pulsar "Entrar"  
**Resultado esperado**: Pantalla Home con partidos disponibles  
**Verificar**: No aparece botón "Panel Admin" en Perfil

### UAT-1.2 Login con cuenta admin
**Pasos**: Introducir `admin@pitchup.app` → pulsar "Entrar"  
**Resultado esperado**: Home normal + **botón "Panel Admin · Crear Partido"** visible en pantalla Perfil  
**Verificar**: `isAdmin = true` en respuesta del login

### UAT-1.3 Sesión persistente
**Pasos**: Cerrar la app, volver a abrir  
**Resultado esperado**: Sigue logueado sin necesidad de introducir email de nuevo

### UAT-1.4 Cerrar sesión
**Pasos**: Perfil → "Cerrar sesión"  
**Resultado esperado**: Vuelta a pantalla de bienvenida, datos borrados

---

## MÓDULO 2 — Visualización de Partidos

### UAT-2.1 Lista de partidos con selector de días
**Pasos**: Pantalla "Inicio", navegar entre días (ayer, hoy, mañana…)  
**Resultado esperado**:
- Ayer: 2 partidos completados visibles (Pachanga Fútbol 5 y Fútbol 8)
- Hoy: 2 partidos completados (09:00, 11:00) + partidos futuros
- Días futuros: partidos programados

### UAT-2.2 Mapa en tarjetas de evento
**Pasos**: Observar las tarjetas en la lista de partidos  
**Resultado esperado**: Miniatura del mapa OSM visible en la parte superior de cada tarjeta con ubicación del campo

### UAT-2.3 Detalle de partido futuro
**Pasos**: Pulsar sobre un partido con estado OPEN  
**Resultado esperado**:
- Mapa ampliado del campo (140px)
- Lista de jugadores confirmados y plazas libres
- Barra de progreso de ocupación
- Precio por persona visible
- Botón "Reservar · €X.XX" en footer

### UAT-2.4 Detalle de partido completado
**Pasos**: Pulsar sobre un partido con estado COMPLETED  
**Resultado esperado**:
- Resultado final marcador (ej. 3 - 2)
- Sección de estadísticas por jugador con ELO ganado/perdido
- Badge "Finalizado" en header
- Sin botón de reserva

---

## MÓDULO 3 — Sistema de Reservas y Pagos

### UAT-3.1 Reserva vía Stripe (flujo principal)
**Pasos**: Entrar en partido → "Reservar · €X.XX"  
**Resultado esperado**:
1. Se abre el navegador del sistema con la página de **Stripe Checkout**
2. Tarjeta de prueba: `4242 4242 4242 4242` / cualquier fecha futura / CVC `123`
3. Stripe redirige a `http://localhost:3001/payment/success` con mensaje de éxito
4. Al cerrar el navegador, el partido muestra la reserva confirmada (webhook confirma)

### UAT-3.1b Reserva con créditos de monedero (descuento automático)
**Precondición**: Usuario con créditos en monedero (de cancelaciones previas)  
**Pasos**: Entrar en partido → "Reservar"  
**Resultado esperado**:
- Si créditos ≥ precio → confirmación inmediata sin Stripe
- Si créditos < precio → Stripe abre por el importe restante; la descripción del checkout muestra "€X.XX de créditos ya descontados"

**Tarjetas de prueba Stripe**:
| Número | Resultado |
|--------|-----------|
| `4242 4242 4242 4242` | Pago exitoso |
| `4000 0025 0000 3155` | Requiere autenticación 3DS |
| `4000 0000 0000 9995` | Pago rechazado |

### UAT-3.3 Cancelación con más de 24h de antelación
**Precondición**: Reserva confirmada, partido en >24h  
**Pasos**: Detalle de evento → "Cancelar reserva" → confirmar  
**Resultado esperado**:
- Aviso: "Cancelación gratuita — el importe vuelve a tu monedero como créditos"
- Reserva cancelada
- Importe **acreditado al monedero** como créditos
- Transacción positiva "Reembolso por cancelación" en historial
- Plaza aparece como libre en la lista del evento

### UAT-3.4 Cancelación tardía (menos de 24h) — PENALIZACIÓN
**Precondición**: Reserva confirmada, partido en <24h  
**Pasos**: Detalle de evento → "Cancelar reserva" → confirmar  
**Resultado esperado**:
- Aviso: "⚠️ Quedan menos de 24h — cancelar ahora supone perder el importe pagado"
- Botón "Cancelar igualmente" (destructivo)
- Booking cancelado, **sin reembolso**
- Penalización de €1 de gestión aplicada al monedero
- Notificación push "Cancelación tardía — sin reembolso"

### UAT-3.5 Lista de espera
**Precondición**: Partido con todas las plazas ocupadas  
**Pasos**: Entrar en partido lleno → "Reservar"  
**Resultado esperado**:
- Mensaje "Añadido a la lista de espera"
- Estado de reserva: WAITING (sin cargo en el monedero)

---

## MÓDULO 4 — Cancelación Automática de Partidos

### UAT-4.1 Auto-cancelación por mínimo no alcanzado
**Precondición**: Partido programado con menos inscritos que `minPlayers`  
**Pasos**: Esperar a 1 hora antes del inicio (o simular via cron)  
**Resultado esperado**:
- Evento marcado como CANCELLED
- Todos los jugadores inscritos reciben notificación push
- Importe **acreditado al monedero** de cada jugador (no devuelto a Stripe)
- Transacción "Reembolso por cancelación del evento" en historial de cada uno

### UAT-4.2 Verificar que créditos del wallet funcionan para pagar
**Precondición**: Usuario con crédito en wallet (ej. tras cancelación anterior)  
**Pasos**: Ir a nuevo partido → "Reservar"  
**Resultado esperado**:
- Se usa el saldo del wallet directamente, sin abrir navegador de Stripe
- Plaza confirmada inmediatamente

---

## MÓDULO 5 — Monedero (Wallet)

### UAT-5.1 Saldo acumulado por cancelación de evento
**Precondición**: Partido cancelado por no alcanzar mínimo  
**Resultado esperado**: Saldo en monedero aumenta con el importe de la reserva

### UAT-5.2 Aplicación automática de créditos en reserva
**Precondición**: Usuario con saldo > 0 en monedero  
**Pasos**: Reservar partido  
**Resultado esperado**: Si créditos ≥ precio → no se abre Stripe. Si parciales → Stripe por el resto

### UAT-5.3 Historial de transacciones
**Pasos**: Cartera → scrollear historial  
**Resultado esperado**:
- Pagos en rojo (negativos)
- Recargas y reembolsos en verde (positivos)
- Descripción clara en cada movimiento

### UAT-5.3 Saldo insuficiente en wallet
**Pasos**: Intentar reservar un partido con wallet a €0  
**Resultado esperado**: Se abre Stripe Checkout (no muestra error de "saldo insuficiente")

---

## MÓDULO 6 — Ranking

### UAT-6.1 Tab ELO
**Pasos**: Ranking → tab "ELO"  
**Resultado esperado**:
- Jugadores ordenados por nivel ELO descendente
- Medallas 🥇🥈🥉 para los 3 primeros
- Buscador funcional

### UAT-6.2 Tab MVP
**Pasos**: Ranking → tab "MVP"  
**Resultado esperado**:
- Jugadores ordenados por nominaciones MVP
- Muestra 🏆 + número de nominaciones

### UAT-6.3 Tab Amigos
**Pasos**: Ranking → tab "Amigos"  
**Resultado esperado**:
- Solo muestra jugadores con estado de amistad ACCEPTED
- Sin buscador en este tab

---

## MÓDULO 7 — Perfil

### UAT-7.1 Gráfico ELO histórico
**Pasos**: Perfil → scroll hasta sección gráfico ELO  
**Resultado esperado**:
- Gráfico SVG con línea de evolución ELO
- Primer y último valor etiquetados
- Badge de tendencia (↑ o ↓)

### UAT-7.2 Estadísticas completas
**Pasos**: Perfil → ver sección de stats  
**Resultado esperado**:
- Partidos, Victorias, Empates, Derrotas
- % Victoria
- MVPs ganados
- Goles marcados
- Nominaciones MVP

### UAT-7.3 Editar perfil y foto
**Pasos**: Perfil → icono editar → cambiar nombre → guardar  
**Resultado esperado**: Nombre actualizado visible inmediatamente

---

## MÓDULO 8 — Panel de Administrador

### UAT-8.1 Visibilidad del botón admin
**Precondición**: Login con `admin@pitchup.app`  
**Pasos**: Ir a Perfil  
**Resultado esperado**: Botón verde "Panel Admin · Crear Partido" visible

### UAT-8.2 Crear partido — Fútbol 5
**Pasos**: Admin → Crear Partido → Fútbol 5 → totalPrice=70 → seleccionar campo → fecha futura → "Publicar Partido"  
**Resultado esperado**:
- Partido creado con `pricePerPerson = 70/10 = €7.00`
- Visible en el Home el día seleccionado
- Estado OPEN, 0/10 jugadores

### UAT-8.3 Crear partido — Fútbol 8
**Pasos**: Admin → Crear Partido → Fútbol 8 → totalPrice=96 → publicar  
**Resultado esperado**:
- `pricePerPerson = 96/16 = €6.00`
- Mín. jugadores: 12 (cancelación automática si <12 inscritos a -1h)

### UAT-8.4 Crear partido — Fútbol 11
**Pasos**: Admin → Crear Partido → Fútbol 11 → totalPrice=110 → publicar  
**Resultado esperado**:
- `pricePerPerson = 110/22 = €5.00`
- Mín. jugadores: 20

### UAT-8.5 Cálculo dinámico visible en formulario
**Pasos**: Cambiar el precio total y observar la línea de desglose  
**Resultado esperado**: 
- "€70 ÷ 10 jugadores = **€7.00 / persona**" actualizado en tiempo real
- Resumen final muestra ambos valores

---

## MÓDULO 9 — Flujo Completo End-to-End

### UAT-9.1 Ciclo completo de un partido
1. `admin@pitchup.app` crea partido Fútbol 8 para mañana, precio total €80
2. 5 jugadores distintos reservan (algunos con wallet, otros con Stripe)
3. Verificar: todos aparecen en la lista de confirmados
4. Admin introduce resultados (3-2, actitudes, MVP)
5. Verificar: ELO de todos los jugadores actualizado
6. Verificar: MVP marcado en el perfil del ganador
7. Verificar: Historial de partido visible en perfil de cada jugador

### UAT-9.2 Ciclo completo de cancelación
1. Admin crea partido para dentro de 2 horas con solo 2 jugadores
2. Cron job detecta mínimo no alcanzado y cancela
3. Verificar: los 2 jugadores reciben créditos en su wallet
4. Verificar: los créditos pueden usarse para reservar otro partido

---

## Notas de entorno de pruebas

- **Stripe CLI**: Para recibir webhooks en local → `stripe listen --forward-to localhost:3001/payments/webhook`
- **Código SMS mock**: siempre `123456`
- **Stripe test cards**: `4242 4242 4242 4242` (éxito) | `4000 0000 0000 9995` (rechazo)
- Los reembolsos NUNCA vuelven a la tarjeta bancaria — siempre se acreditan al monedero
- Los créditos del monedero son intercambiables con pagos Stripe para futuros partidos
