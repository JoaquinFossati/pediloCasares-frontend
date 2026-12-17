import api from './client';

// ── Auth ──────────────────────────────────────────────────────────────
export const authAPI = {
  login:          (data) => api.post('/auth/login', data),
  register:       (data) => api.post('/auth/register', data),
  logout:         ()     => api.post('/auth/logout'),
  refreshToken:   (data) => api.post('/auth/refresh-token', data),
  forgotPassword: (data) => api.post('/auth/forgot-password', data),
  resetPassword:  (data) => api.post('/auth/reset-password', data),
};

// ── Usuarios ──────────────────────────────────────────────────────────
export const usuariosAPI = {
  perfil:           ()     => api.get('/usuarios/perfil'),
  actualizarPerfil: (data) => api.patch('/usuarios/perfil', data),
  cambiarPassword:  (data) => api.patch('/usuarios/cambiar-password', data),
  toggleEnLinea:          (data) => api.patch('/usuarios/en-linea', data),
  guardarFcmToken:        (data) => api.post('/usuarios/fcm-token', data),
  deliveriesDisponibles:  ()     => api.get('/usuarios/deliveries-disponibles'),
  estadisticas:     ()     => api.get('/usuarios/estadisticas'),
  // Direcciones
  listarDirecciones:   ()      => api.get('/usuarios/direcciones'),
  crearDireccion:      (data)  => api.post('/usuarios/direcciones', data),
  actualizarDireccion: (id, d) => api.patch(`/usuarios/direcciones/${id}`, d),
  eliminarDireccion:   (id)    => api.delete(`/usuarios/direcciones/${id}`),
  setPrincipal:        (id)    => api.patch(`/usuarios/direcciones/${id}/principal`),
  // Admin
  listarUsuarios:    (params) => api.get('/usuarios', { params }),
  obtenerUsuario:    (id)     => api.get(`/usuarios/${id}`),
  actualizarUsuario: (id, d)  => api.patch(`/usuarios/${id}`, d),
  toggleEstado:      (id)     => api.patch(`/usuarios/${id}/estado`),
  crearAdmin:        (data)   => api.post('/usuarios/admin', data),
};

// ── Comercios ─────────────────────────────────────────────────────────
export const comerciosAPI = {
  listar:         (params) => api.get('/comercios', { params }),
  stats:          ()       => api.get('/comercios/stats'),
  obtener:        (id)     => api.get(`/comercios/${id}`),
  detalle:        (id)     => api.get(`/comercios/${id}`),
  calificaciones: (id, params) => api.get(`/comercios/${id}/calificaciones`, { params }),
  reportarResena: (pedidoId, data) => api.post(`/comercios/resenas/${pedidoId}/reportar`, data),
  listarReportesResenas: (params) => api.get('/comercios/admin/resenas/reportes', { params }),
  resolverReporteResena: (id, data) => api.patch(`/comercios/admin/resenas/reportes/${id}/resolver`, data),
  crear:          (data)   => api.post('/comercios', data),
  actualizar:     (id, d)  => api.patch(`/comercios/${id}`, d),
  cambiarEstado:  (id, d)  => api.patch(`/comercios/${id}/estado`, d),
  resetearCostosEnvio: () => api.patch('/comercios/reset/costos-envio'),
  resetearComisiones:  () => api.patch('/comercios/reset/comisiones'),
  eliminar:       (id)     => api.delete(`/comercios/${id}`),
  subirFoto:      (formData) => api.post('/upload/comercio', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  // Categorías
  listarCategorias: (id)     => api.get(`/comercios/${id}/categorias`),
  crearCategoria:   (id, d)  => api.post(`/comercios/${id}/categorias`, d),
  editarCategoria:  (id, d)  => api.patch(`/comercios/categorias/${id}`, d),
  eliminarCategoria:(id)     => api.delete(`/comercios/categorias/${id}`),
};

// ── Productos ─────────────────────────────────────────────────────────
export const productosAPI = {
  listar:           (params) => api.get('/productos', { params }),
  obtener:          (id)     => api.get(`/productos/${id}`),
  misComercioProd:  ()       => api.get('/productos/mi-comercio'),
  crear:            (data)   => api.post('/productos', data),
  actualizar:       (id, d)  => api.patch(`/productos/${id}`, d),
  actualizarVariantes: (id, variantes) => api.put(`/productos/${id}/variantes`, { variantes }),
  eliminar:         (id)     => api.delete(`/productos/${id}`),
  subirFoto:        (formData) => api.post('/upload/producto', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  importar:         (productos) => api.post('/productos/importar', { productos }),
};

// ── Pedidos ───────────────────────────────────────────────────────────
export const pedidosAPI = {
  crear:                (data)       => api.post('/pedidos', data),
  obtener:              (id)         => api.get(`/pedidos/${id}`),
  detalle:              (id)         => api.get(`/pedidos/${id}`),
  misPedidos:           (params)     => api.get('/pedidos/mis-pedidos', { params }),
  misEntregas:          (params)     => api.get('/pedidos/mis-entregas', { params }),
  historialDelivery:    ()           => api.get('/pedidos/mis-entregas'),
  activos:              ()           => api.get('/pedidos/activos-comercio'),
  historialAdmin:       (params)     => api.get('/pedidos/admin/historial', { params }),
  historialComercio:    (params)     => api.get('/pedidos/historial-comercio', { params }),
  pedidosComercio:      (id, p)      => api.get(`/pedidos/comercio/${id}`, { params: p }),
  disponibles:          ()           => api.get('/pedidos/disponibles'),
  pedidosDisponibles:   ()           => api.get('/pedidos/disponibles'),
  cambiarEstado:        (id, estado, motivoCancelacion, codigoVerificacion) => api.patch(`/pedidos/${id}/estado`, { estado, ...(motivoCancelacion ? { motivoCancelacion } : {}), ...(codigoVerificacion ? { codigoVerificacion } : {}) }),
  tomarEntrega:         (id)         => api.post(`/pedidos/${id}/tomar`),
  liberarEntrega:       (id)         => api.post(`/pedidos/${id}/liberar`),
  aceptar:              (id)         => api.post(`/pedidos/${id}/aceptar`),
  confirmarRetiro:      (id, codigo) => api.post(`/pedidos/${id}/confirmar-retiro`, { codigo }),
  confirmarEntrega:     (id, codigo) => api.post(`/pedidos/${id}/confirmar-entrega`, { codigo }),
  calificar:            (id, d)      => api.post(`/pedidos/${id}/calificar`, d),
  alertarLlegada:       (id)         => api.post(`/pedidos/${id}/alertar-llegada`),
  avisarPago:           (id)         => api.post(`/pedidos/${id}/avisar-pago`),
  marcarReembolsoResuelto: (id)      => api.post(`/pedidos/${id}/reembolso-resuelto`),
  editarItems:          (id, items, extra = {}) => api.put(`/pedidos/${id}/items`, { items, ...extra }),
  subirComprobante:     (formData)   => api.post('/upload/comprobante', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
};

// ── Dashboard ─────────────────────────────────────────────────────────
export const dashboardAPI = {
  adminKpis:           ()        => api.get('/dashboard/admin/kpis'),
  transaccionesPorHora:()        => api.get('/dashboard/admin/transacciones-por-hora'),
  comerciosPopulares:  (params)  => api.get('/dashboard/admin/comercios-populares', { params }),
  rankingDelivery:     (params)  => api.get('/dashboard/admin/ranking-delivery', { params }),
  ingresos:            (params)  => api.get('/dashboard/admin/ingresos', { params }),
  comercio:            ()        => api.get('/dashboard/comercio'),
  comerciante:         (id)      => api.get(`/dashboard/comercio/${id}`),
  delivery:            ()        => api.get('/dashboard/delivery'),
};

// ── Chat ──────────────────────────────────────────────────────────────
export const chatAPI = {
  historial:  (pedidoId, params) => api.get(`/chat/${pedidoId}/mensajes`, { params }),
  noLeidos:   ()                 => api.get('/chat/no-leidos'),
};

// ── Transacciones ─────────────────────────────────────────────────────
export const transaccionesAPI = {
  listar:     (params) => api.get('/transacciones', { params }),
  obtener:    (id)     => api.get(`/transacciones/${id}`),
  reembolsar: (id)     => api.post(`/transacciones/${id}/reembolsar`),
};

// ── Notificaciones ────────────────────────────────────────────────────
export const notificacionesAPI = {
  listar:            ()   => api.get('/notificaciones'),
  contarNoLeidas:    ()   => api.get('/notificaciones/no-leidas'),
  marcarLeida:       (id) => api.patch(`/notificaciones/${id}/leer`),
  marcarTodasLeidas: ()   => api.patch('/notificaciones/leer-todo'),
  testPush:          ()   => api.post('/notificaciones/test-push'),
};

// ── Cupones ───────────────────────────────────────────────────────────
export const cuponesAPI = {
  listar:       ()      => api.get('/cupones'),
  crear:        (data)  => api.post('/cupones', data),
  toggleActivo: (id)    => api.patch(`/cupones/${id}/toggle`),
  eliminar:     (id)    => api.delete(`/cupones/${id}`),
  validar:      (data)  => api.post('/cupones/validar', data),
};

// ── Pagos online ──────────────────────────────────────────────────────────
export const pagosAPI = {
  infoCuenta:         ()          => api.get('/pagos/info-cuenta'),
  crearPreferenciaMP: (pedidoId)  => api.post('/pagos/mp/preferencia', { pedidoId }),
  informarTransferencia: (pedidoId) => api.patch(`/pagos/${pedidoId}/informar-transferencia`),
  confirmarManual:    (pedidoId)  => api.patch(`/pagos/${pedidoId}/confirmar`),
  rechazarManual:     (pedidoId)  => api.patch(`/pagos/${pedidoId}/rechazar`),
};

// Devoluciones (admin)
export const devolucionesAPI = {
  solicitar:        (data)     => api.post('/devoluciones/solicitar', data),
  listarAdmin:      (params)   => api.get('/devoluciones/admin', { params }),
  obtenerAdmin:     (id)       => api.get(`/devoluciones/admin/${id}`),
  aceptar:          (id)       => api.patch(`/devoluciones/admin/${id}/aceptar`),
  pagar:            (id)       => api.patch(`/devoluciones/admin/${id}/pagar`),
  rechazar:         (id, motivo) => api.patch(`/devoluciones/admin/${id}/rechazar`, { motivo }),
  actualizarAlias:  (id, alias) => api.patch(`/devoluciones/admin/${id}/alias`, { alias }),
};

// ── Configuración de la plataforma ────────────────────────────────────
export const configuracionAPI = {
  obtener:            ()     => api.get('/configuracion'),
  actualizarComision: (pct)  => api.put('/configuracion/comision', { comisionGlobal: pct }),
  actualizarCostoEnvio: (monto) => api.put('/configuracion/costo-envio', { costoEnvioGlobal: monto }),
  servicioTecnico:    ()     => api.get('/configuracion/servicio-tecnico'),
  actualizarServicioTecnico: (data) => api.put('/configuracion/servicio-tecnico', data),
};

// ── Wallet ─────────────────────────────────────────────────────────────
export const walletAPI = {  miBilletera:    ()      => api.get('/wallet/mi-billetera'),
  retirar:        (data)  => api.post('/wallet/retiro', data),
  crearRecarga:   (data)  => api.post('/wallet/recargas', data),
  estadoRecarga:  (id)    => api.get(`/wallet/recargas/${id}`),
  configurarAlias:(alias) => api.patch('/wallet/alias', { alias }),
  resumenAdmin:   ()      => api.get('/wallet/admin/resumen'),
  ajuste:         (data)  => api.post('/wallet/admin/ajuste', data),
  listarSocios:   ()      => api.get('/wallet/admin/socios'),
  guardarSocio:   (data)  => api.post('/wallet/admin/socios', data),
  eliminarSocio:  (id)    => api.delete(`/wallet/admin/socios/${id}`),
  retirarSocio:   (data)  => api.post('/wallet/admin/retiro-socio', data),
  retirosAdmin:   ()      => api.get('/wallet/admin/retiros'),
  obtenerRetiroAdmin: (id) => api.get(`/wallet/admin/retiros/${id}`),
  pagarRetiro:    (id)    => api.patch(`/wallet/admin/retiros/${id}/pagar`),
  rechazarRetiro: (id, motivo) => api.patch(`/wallet/admin/retiros/${id}/rechazar`, { motivo }),
};
