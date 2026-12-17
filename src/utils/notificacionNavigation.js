/**
 * Redirige al lugar correspondiente cuando el usuario toca una notificación
 * (tanto desde la lista in-app como desde una push del sistema).
 *
 * `nav` puede ser el objeto navigation de una pantalla o navigationRef.
 * `notif` puede ser la notificación completa ({ titulo, tipo, data }) o
 * directamente el objeto `data`.
 */
const parseData = (value) => {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' ? value : {};
};

const irTab = (nav, tab, params) => {
  if (params !== undefined) {
    nav.navigate('Tabs', { screen: tab, params });
  } else {
    nav.navigate('Tabs', { screen: tab });
  }
};

export function navegarNotificacion(nav, notif, rol) {
  if (!nav || !rol) return false;

  const esObjetoNotif = notif && typeof notif === 'object' && ('data' in notif || 'titulo' in notif || 'mensaje' in notif);
  const data = parseData(esObjetoNotif ? notif.data : notif);
  const titulo = String((esObjetoNotif ? notif.titulo : '') || '').toLowerCase();
  const tipo = esObjetoNotif ? notif.tipo : null;

  const pedidoId = data.pedidoId || data.pedido_id || null;
  const solicitudDevolucionId = data.solicitudDevolucionId || data.devolucionId || null;
  const screen = data.screen || null;
  const esTest = !!data.test || screen === 'Notificaciones';
  const esWallet = tipo === 'wallet' || screen === 'Billetera' || !!data.solicitudRetiroId ||
    titulo.includes('billetera') || titulo.includes('saldo acreditado') ||
    titulo.includes('ajuste') || titulo.includes('retiro') ||
    titulo.includes('pago acreditado') || titulo.includes('comisión descontada') ||
    titulo.includes('ganancia acreditada') || titulo.includes('envío cobrado');

  try {
    if (rol === 'cliente') {
      if (screen === 'PedidoConfirmado' || titulo.includes('comprobante enviado')) {
        if (pedidoId) {
          nav.navigate('PedidoConfirmado', { pedidoId });
          return true;
        }
      }
      if (pedidoId) {
        nav.navigate('Tracking', { pedidoId });
        return true;
      }
      if (screen === 'Billetera' || esWallet) {
        irTab(nav, 'Perfil');
        return true;
      }
      if (esTest) {
        nav.navigate('Notificaciones');
        return true;
      }
      return false;
    }

    if (rol === 'comerciante') {
      if (esWallet) {
        irTab(nav, 'Billetera');
        return true;
      }
      if (screen === 'Dashboard' || data.tipo === 'reporte_resena_resuelto' || titulo.includes('reporte de reseña')) {
        irTab(nav, 'Dashboard');
        return true;
      }
      if (esTest) {
        nav.navigate('Notificaciones');
        return true;
      }
      if (pedidoId) {
        const esHistorial = screen === 'Historial' || screen === 'HistorialComercio' || (
          !['PedidosActivos', 'DevolucionPago'].includes(screen) && (
            titulo.includes('cancelado') ||
            titulo.includes('calificación') ||
            titulo.includes('retirado por el delivery') ||
            titulo.includes('encargue')
          )
        );
        if (esHistorial) {
          irTab(nav, 'Historial', { pedidoId });
        } else {
          irTab(nav, 'Pedidos', { screen: 'PedidosActivos', params: { pedidoId } });
        }
        return true;
      }
      if (screen === 'PedidosActivos') {
        irTab(nav, 'Pedidos', { screen: 'PedidosActivos' });
        return true;
      }
      if (screen === 'Historial') {
        irTab(nav, 'Historial');
        return true;
      }
      return false;
    }

    if (rol === 'admin') {
      if (data.tipo === 'reporte_resena' || screen === 'ReportesResenas' || titulo.includes('reseña reportada')) {
        nav.navigate('ReportesResenas', data.reporteId ? { reporteId: data.reporteId } : undefined);
        return true;
      }
      if (solicitudDevolucionId && (screen === 'DevolucionPago' || screen === 'Devoluciones' || titulo.includes('devoluci'))) {
        nav.navigate('DevolucionPago', { devolucionId: solicitudDevolucionId });
        return true;
      }
      if (screen === 'Devoluciones' || titulo.includes('devoluci')) {
        nav.navigate('Devoluciones');
        return true;
      }
      if (esWallet) {
        irTab(nav, 'Billetera');
        return true;
      }
      if (esTest) {
        nav.navigate('Notificaciones');
        return true;
      }
      if (pedidoId) {
        irTab(nav, 'Pedidos', { pedidoId });
        return true;
      }
      if (screen === 'HistorialAdmin') {
        irTab(nav, 'Pedidos');
        return true;
      }
      return false;
    }

    if (rol === 'delivery') {
      if (esWallet) {
        irTab(nav, 'Billetera');
        return true;
      }
      if (screen === 'Disponibles' || titulo.includes('pedido disponible')) {
        nav.navigate('Disponibles', pedidoId ? { pedidoId } : undefined);
        return true;
      }
      if (screen === 'EntregaActiva' && pedidoId) {
        nav.navigate('EntregaActiva', { pedidoId });
        return true;
      }
      if (esTest) {
        nav.navigate('Notificaciones');
        return true;
      }
      if (pedidoId) {
        irTab(nav, 'Historial', { pedidoId });
        return true;
      }
      irTab(nav, 'Inicio');
      return true;
    }

    return false;
  } catch (err) {
    console.warn('[notificacion] No se pudo navegar:', err?.message || err);
    return false;
  }
}
