import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, SectionList, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, ActivityIndicator, Modal,
  TextInput, KeyboardAvoidingView, Platform, DeviceEventEmitter,
  Image, Linking,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faList, faTableCells, faMotorcycle, faPersonWalking, faBell, faBox, faCalendarDays, faUser, faPhone, faMapLocationDot, faComment, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons';
import { pedidosAPI, pagosAPI } from '../../api';
import { useSocket } from '../../hooks/useSocket';
import { COLORS, fp, labelPago } from '../../constants';

const ESTADOS_ACTIVOS = ['pendiente', 'preparando', 'listo'];

const ESTADO_CONFIG = {
  pendiente:  { label: 'Nuevo',       color: '#FF9800', bg: '#FFF3E0', next: 'preparando', nextLabel: 'Aceptar' },
  preparando: { label: 'Preparando',  color: '#2196F3', bg: '#E3F2FD', next: 'listo',      nextLabel: 'Listo' },
  listo:      { label: 'Listo',       color: '#9C27B0', bg: '#F3E5F5', next: null,         nextLabel: null },
};

const calcTiempoMax = (detalles) => {
  if (!detalles?.length) return null;
  const max = Math.max(...detalles.map(d => d.tiempoPreparacion || 0));
  return max > 0 ? max : null;
};

// Agrupa un array en pares: [a,b,c,d,e] → [[a,b],[c,d],[e]]
const toPairs = (arr) => {
  const pairs = [];
  for (let i = 0; i < arr.length; i += 2) pairs.push(arr.slice(i, i + 2));
  return pairs;
};

/* ─── Tarjeta compacta para vista grilla ───────────────────────── */
const PedidoCardGrid = ({ pedido, onVerDetalle }) => {
  const cfg     = ESTADO_CONFIG[pedido.estado];
  const esRetiro = pedido.tipoEntrega === 'retiro';
  const hora    = new Date(pedido.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const nombre  = pedido.cliente?.nombre || pedido.Cliente?.nombre || '—';

  return (
    <TouchableOpacity style={styles.gridCard} onPress={onVerDetalle} activeOpacity={0.75}>
      {/* Estado badge */}
      <View style={[styles.gridEstadoBadge, { backgroundColor: cfg.bg }]}>
        <Text style={[styles.gridEstadoTxt, { color: cfg.color }]}>{cfg.label}</Text>
      </View>

      {/* Número */}
      <Text style={styles.gridNum}>#{pedido.numeroPedido}</Text>

      {/* Cliente */}
      <Text style={styles.gridCliente} numberOfLines={1}>{nombre}</Text>

      {/* Hora */}
      <Text style={styles.gridHora}>{hora}</Text>

      {/* Footer: total + tipo entrega */}
      <View style={styles.gridFooter}>
        <Text style={styles.gridTotal}>${fp(pedido.total)}</Text>
        <FontAwesomeIcon icon={esRetiro ? faPersonWalking : faMotorcycle} size={14} color={COLORS.textSecondary} />
      </View>
    </TouchableOpacity>
  );
};

const PedidoCard = ({ pedido, onCambiarEstado, onCancelar, onChat, onCodigoRetiro, onVerDetalle }) => {
  const cfg = ESTADO_CONFIG[pedido.estado];
  const fecha = new Date(pedido.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  const esRetiro = pedido.tipoEntrega === 'retiro';
  const nextState = esRetiro && pedido.estado === 'listo' ? 'entregado' : cfg.next;
  const nextLabel = esRetiro && pedido.estado === 'listo' ? 'Entregado ✓' : cfg.nextLabel;

  return (
    <View style={styles.card}>
      {/* Zona tappable → abre modal de detalle */}
      <TouchableOpacity activeOpacity={0.7} onPress={onVerDetalle}>
        <View style={styles.cardTop}>
          <View>
            <Text style={styles.cardNum}>#{pedido.numeroPedido}</Text>
            <Text style={styles.cardFecha}>{fecha}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {esRetiro && (
              <View style={styles.retiroBadge}>
                <FontAwesomeIcon icon={faPersonWalking} size={12} color="#4A5568" style={{ marginRight: 4 }} /><Text style={styles.retiroBadgeTxt}>Retiro</Text>
              </View>
            )}
            <View style={[styles.estadoBadge, { backgroundColor: cfg.bg }]}>
              <Text style={[styles.estadoText, { color: cfg.color }]}>{cfg.label}</Text>
            </View>
          </View>
        </View>

        <View style={styles.clienteRow}>
          <FontAwesomeIcon icon={faUser} size={12} color={COLORS.textSecondary} style={{ marginRight: 4 }} />
          <Text style={styles.clienteNombre}>{pedido.cliente?.nombre || pedido.Cliente?.nombre}</Text>
        </View>

        {/* Preview de items */}
        <Text style={styles.itemsPreview} numberOfLines={2}>
          {pedido.detalles?.map(d =>
            `${Number(d.cantidad) % 1 !== 0 ? '½' : `${d.cantidad}x`} ${d.nombreProducto}`
          ).join(' · ')}
        </Text>

        <View style={styles.cardFooter}>
          <Text style={styles.cardTotal}>${fp(pedido.total)}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.metodoPago}>{labelPago(pedido.metodoPago, pedido.billetera)}</Text>
            {pedido.pagoEstado === 'pendiente' && (
              <View style={styles.pagoBadge}>
                <Text style={styles.pagoBadgeTxt}>⏳ Sin confirmar</Text>
              </View>
            )}
            {pedido.pagoEstado === 'informado' && (
              <View style={[styles.pagoBadge, { backgroundColor: COLORS.primary + '20' }]}>
                <Text style={[styles.pagoBadgeTxt, { color: COLORS.primary }]}>📩 Transferencia informada</Text>
              </View>
            )}
            {pedido.pagoEstado === 'pagado' && (
              <View style={[styles.pagoBadge, { backgroundColor: COLORS.success + '20' }]}>
                <Text style={[styles.pagoBadgeTxt, { color: COLORS.success }]}>✅ Pagado</Text>
              </View>
            )}
          </View>
          <Text style={styles.verDetalleTxt}>Ver detalle →</Text>
        </View>
      </TouchableOpacity>

      {/* Código retiro delivery */}
      {pedido.estado === 'listo' && pedido.codigoRetiro && !esRetiro && (
        <View style={styles.codigoBox}>
          <Text style={styles.codigoLabel}>Código para el delivery</Text>
          <Text style={styles.codigoCodigo}>{pedido.codigoRetiro}</Text>
          <Text style={styles.codigoHint}>Dáselo al repartidor cuando venga a buscar el pedido</Text>
        </View>
      )}

      {/* Acciones */}
      <View style={styles.actionsRow}>
        <TouchableOpacity style={[styles.actionBtn, styles.chatBtn]} onPress={() => onChat('cliente_comercio')}>
          <FontAwesomeIcon icon={faUser} size={16} color={COLORS.primary} />
        </TouchableOpacity>
        {pedido.deliveryId && (
          <TouchableOpacity style={[styles.actionBtn, styles.chatBtn]} onPress={() => onChat('comercio_delivery')}>
            <FontAwesomeIcon icon={faMotorcycle} size={16} color={COLORS.primary} />
          </TouchableOpacity>
        )}
        {['pendiente', 'preparando'].includes(pedido.estado) && (
          <TouchableOpacity style={[styles.actionBtn, styles.cancelBtn]} onPress={onCancelar}>
            <Text style={styles.cancelBtnText}>
              {pedido.estado === 'pendiente' ? 'Rechazar' : 'Cancelar'}
            </Text>
          </TouchableOpacity>
        )}
        {nextState && (
          <TouchableOpacity
            style={[styles.actionBtn, styles.nextBtn, nextState === 'entregado' && { backgroundColor: COLORS.success }]}
            onPress={() => nextState === 'entregado' ? onCodigoRetiro(pedido.id) : onCambiarEstado(pedido.id, nextState)}
          >
            <Text style={styles.nextBtnText}>{nextLabel}{nextState !== 'entregado' ? ' →' : ''}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

// ── Modal detalle de pedido ───────────────────────────────────────────────────
const ModalDetallePedido = ({ pedido, visible, onClose, onCambiarEstado, onCancelar, onCodigoRetiro, onChat, onConfirmarPago, onAvisarPago }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  if (!pedido) return null;
  const cfg      = ESTADO_CONFIG[pedido.estado];
  const esRetiro = pedido.tipoEntrega === 'retiro';
  const nextState = esRetiro && pedido.estado === 'listo' ? 'entregado' : cfg.next;
  const nextLabel = esRetiro && pedido.estado === 'listo' ? 'Entregado ✓' : cfg.nextLabel;
  const fecha = new Date(pedido.createdAt).toLocaleString('es-AR', {
    weekday: 'short', day: 'numeric', month: 'short',
    hour: '2-digit', minute: '2-digit',
  });
  const fechaEncargue = pedido.programadoPara
    ? new Date(pedido.programadoPara).toLocaleString('es-AR', {
        weekday: 'short', day: 'numeric', month: 'short',
        hour: '2-digit', minute: '2-digit',
      })
    : null;
  const tiempoMax = calcTiempoMax(pedido.detalles);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.detalleOverlay}>
        <View style={[styles.detalleBox, { paddingBottom: 20 + bottomInset }]}>
          {/* Handle */}
          <View style={styles.detalleHandle} />

          {/* Encabezado */}
          <View style={styles.detalleHeader}>
            <View>
              <Text style={styles.detalleNum}>#{pedido.numeroPedido}</Text>
              <Text style={styles.detalleFecha}>{fecha}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              {esRetiro && (
                <View style={styles.retiroBadge}>
                  <FontAwesomeIcon icon={faPersonWalking} size={12} color="#4A5568" style={{ marginRight: 4 }} /><Text style={styles.retiroBadgeTxt}>Retiro</Text>
                </View>
              )}
              <View style={[styles.estadoBadge, { backgroundColor: cfg.bg }]}>
                <Text style={[styles.estadoText, { color: cfg.color }]}>{cfg.label}</Text>
              </View>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Cliente */}
            <View style={styles.detalleSeccion}>
              <Text style={styles.detalleSectionTitle}>CLIENTE</Text>
              <View style={styles.detalleValorRow}>
                <FontAwesomeIcon icon={faUser} size={13} color={COLORS.textPrimary} style={{ marginRight: 6 }} />
                <Text style={styles.detalleValor}>{pedido.cliente?.nombre || pedido.Cliente?.nombre}</Text>
              </View>
              {pedido.cliente?.telefono && (
                <View style={styles.detalleValorRow}>
                  <FontAwesomeIcon icon={faPhone} size={13} color={COLORS.textSecondary} style={{ marginRight: 6 }} />
                  <Text style={styles.detalleValorSub}>{pedido.cliente.telefono}</Text>
                </View>
              )}
            </View>

            {/* Entrega */}
            {!esRetiro && pedido.direccionEntrega && (
              <View style={styles.detalleSeccion}>
                <Text style={styles.detalleSectionTitle}>DIRECCIÓN DE ENTREGA</Text>
                <View style={styles.detalleValorRow}>
                  <FontAwesomeIcon icon={faMapLocationDot} size={13} color={COLORS.primary} style={{ marginRight: 6 }} />
                  <Text style={styles.detalleValor}>{pedido.direccionEntrega}</Text>
                </View>
              </View>
            )}

            {/* Programado */}
            {fechaEncargue && (
              <View style={[styles.detalleSeccion, { backgroundColor: '#EEF2FF', borderRadius: 10, borderLeftWidth: 3, borderLeftColor: '#6366F1' }]}>
                <Text style={[styles.detalleSectionTitle, { color: '#4338CA' }]}>PEDIDO PROGRAMADO</Text>
                <View style={styles.detalleValorRow}>
                  <FontAwesomeIcon icon={faCalendarDays} size={13} color="#4338CA" style={{ marginRight: 6 }} />
                  <Text style={[styles.detalleValor, { color: '#4338CA' }]}>Para el {fechaEncargue}</Text>
                </View>
              </View>
            )}

            {/* Tiempo estimado */}
            {tiempoMax && pedido.estado === 'preparando' && (
              <View style={styles.detalleSeccion}>
                <Text style={styles.detalleSectionTitle}>TIEMPO ESTIMADO</Text>
                <Text style={[styles.detalleValor, { color: '#F59E0B' }]}>~{tiempoMax} min</Text>
              </View>
            )}

            {/* Productos */}
            <View style={styles.detalleSeccion}>
              <Text style={styles.detalleSectionTitle}>PRODUCTOS</Text>
              {pedido.detalles?.map((d, i) => (
                <View key={d.id || i} style={styles.detalleItem}>
                  <View style={styles.detalleItemRow}>
                    <Text style={styles.detalleItemCant}>
                      {Number(d.cantidad) % 1 !== 0 ? '½' : `${d.cantidad}x`}
                    </Text>
                    <Text style={styles.detalleItemNom}>{d.nombreProducto}</Text>
                    <Text style={styles.detalleItemPrecio}>${fp(d.precioUnitario * d.cantidad)}</Text>
                  </View>
                  {d.variantes?.length > 0 && (
                    <View style={styles.detalleVariantes}>
                      {d.variantes.map((v, vi) => (
                        <Text key={vi} style={styles.detalleVarianteTxt}>· {v.nombre} ×{v.cantidad}</Text>
                      ))}
                    </View>
                  )}
                  {d.observaciones ? (
                    <View style={styles.detalleValorRow}>
                      <FontAwesomeIcon icon={faComment} size={11} color={COLORS.textSecondary} style={{ marginRight: 4 }} />
                      <Text style={styles.detalleObsTxt}>{d.observaciones}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>

            {/* Resumen económico */}
            <View style={styles.detalleSeccion}>
              <Text style={styles.detalleSectionTitle}>RESUMEN</Text>
              <View style={styles.detalleResumenRow}>
                <Text style={styles.detalleResumenLabel}>Subtotal (tu venta)</Text>
                <Text style={styles.detalleResumenVal}>${fp(pedido.subtotal)}</Text>
              </View>
              {pedido.costoEnvio > 0 && (
                <View style={styles.detalleResumenRow}>
                  <Text style={styles.detalleResumenLabel}>Envío</Text>
                  <Text style={styles.detalleResumenVal}>${fp(pedido.costoEnvio)}</Text>
                </View>
              )}
              {parseFloat(pedido.comision) > 0 && (
                <View style={styles.detalleResumenRow}>
                  <Text style={styles.detalleResumenLabel}>Servicio de plataforma</Text>
                  <Text style={styles.detalleResumenVal}>${fp(pedido.comision)}</Text>
                </View>
              )}
              <View style={styles.detalleResumenRow}>
                <Text style={[styles.detalleResumenLabel, { fontWeight: '800', fontSize: 16 }]}>Total</Text>
                <Text style={[styles.detalleResumenVal, { fontWeight: '800', fontSize: 16, color: COLORS.primary }]}>${fp(pedido.total)}</Text>
              </View>
              <View style={styles.detalleResumenRow}>
                <Text style={styles.detalleResumenLabel}>Método de pago</Text>
                <Text style={styles.detalleResumenVal}>{labelPago(pedido.metodoPago, pedido.billetera)}</Text>
              </View>
              {pedido.pagoEstado && (
                <View style={styles.detalleResumenRow}>
                  <Text style={styles.detalleResumenLabel}>Estado del pago</Text>
                  <Text style={[
                    styles.detalleResumenVal,
                    pedido.pagoEstado === 'pagado' ? { color: COLORS.success, fontWeight: '700' } :
                    pedido.pagoEstado === 'rechazado' ? { color: COLORS.error, fontWeight: '700' } :
                    pedido.pagoEstado === 'informado' ? { color: COLORS.primary, fontWeight: '700' } :
                    { color: COLORS.warning, fontWeight: '700' },
                  ]}>
                    {pedido.pagoEstado === 'pagado' ? '✅ Confirmado' :
                     pedido.pagoEstado === 'rechazado' ? '❌ Rechazado' :
                     pedido.pagoEstado === 'informado' ? '📩 Transferencia informada' : '⏳ Pendiente'}
                  </Text>
                </View>
              )}
            </View>

            {/* Comprobante y alertas de pago */}
            {pedido.metodoPago === 'transferencia' && (
              <View style={styles.detalleSeccion}>
                <Text style={styles.detalleSectionTitle}>PAGO</Text>
                {pedido.pagoEstado !== 'pagado' && (
                  <View style={styles.alertaPagoBox}>
                    <Text style={styles.alertaPagoTxt}>
                      ⚠️ El pago no está confirmado. El pedido no se puede entregar al delivery hasta acreditarlo.
                    </Text>
                  </View>
                )}
                {parseFloat(pedido.reembolsoPendiente) > 0 && (
                  <View style={styles.alertaPagoBox}>
                    <Text style={styles.alertaPagoTxt}>
                      💸 Devolución pendiente al cliente: ${fp(pedido.reembolsoPendiente)}
                    </Text>
                  </View>
                )}
                {pedido.comprobanteUrl ? (
                  <>
                    <TouchableOpacity
                      style={styles.comprobanteBtn}
                      onPress={() => { Linking.openURL(pedido.comprobanteUrl).catch(() => {}); }}
                    >
                      <Text style={styles.comprobanteBtnTxt}>
                        🧾 Ver comprobante de pago{(parseFloat(pedido.comprobanteMonto) || 0) > 0 ? ` ($${fp(pedido.comprobanteMonto)})` : ''}
                      </Text>
                    </TouchableOpacity>
                    <Image source={{ uri: pedido.comprobanteUrl }} style={styles.comprobanteImg} resizeMode="contain" />
                  </>
                ) : (
                  <Text style={styles.sinComprobanteTxt}>El cliente todavía no compartió comprobante.</Text>
                )}
              </View>
            )}

            {/* Código retiro delivery */}
            {pedido.codigoRetiro && !esRetiro && (
              <View style={[styles.detalleSeccion, styles.codigoBox]}>
                <Text style={styles.codigoLabel}>Código para el delivery</Text>
                <Text style={styles.codigoCodigo}>{pedido.codigoRetiro}</Text>
              </View>
            )}

            <View style={{ height: 16 }} />
          </ScrollView>

          {pedido.metodoPago === 'transferencia' && pedido.pagoEstado !== 'pagado' && (
            <TouchableOpacity
              style={styles.avisarPagoBtn}
              onPress={() => onAvisarPago(pedido.id)}
            >
              <Text style={styles.avisarPagoBtnTxt}>⚠️ Avisar al cliente que el pago no está confirmado</Text>
            </TouchableOpacity>
          )}

          {/* ── Acciones ─────────────────────────────────────────── */}
          <View style={styles.detalleAcciones}>
            {/* Chat cliente */}
            <TouchableOpacity
              style={[styles.detalleAccionBtn, styles.detalleChatBtn]}
              onPress={() => { onClose(); onChat('cliente_comercio'); }}
            >
              <FontAwesomeIcon icon={faUser} size={18} color={COLORS.primary} />
            </TouchableOpacity>

            {/* Chat delivery (solo si hay delivery asignado) */}
            {pedido.deliveryId && (
              <TouchableOpacity
                style={[styles.detalleAccionBtn, styles.detalleChatBtn]}
                onPress={() => { onClose(); onChat('comercio_delivery'); }}
              >
                <FontAwesomeIcon icon={faMotorcycle} size={18} color={COLORS.primary} />
              </TouchableOpacity>
            )}

            {/* Confirmar pago manual (transferencia pendiente) */}
            {pedido.metodoPago === 'transferencia' && (pedido.pagoEstado === 'pendiente' || pedido.pagoEstado === 'informado') && (
              <TouchableOpacity
                style={[styles.detalleAccionBtn, { backgroundColor: COLORS.success, flex: 1 }]}
                onPress={() => { onClose(); onConfirmarPago(pedido.id); }}
              >
                <Text style={[styles.detalleNextTxt]}>✅ Confirmar pago</Text>
              </TouchableOpacity>
            )}

            {/* Rechazar / Cancelar */}
            {['pendiente', 'preparando'].includes(pedido.estado) && (
              <TouchableOpacity
                style={[styles.detalleAccionBtn, styles.detalleCancelBtn]}
                onPress={() => { onClose(); onCancelar(); }}
              >
                <Text style={styles.detalleCancelTxt}>
                  {pedido.estado === 'pendiente' ? 'Rechazar' : 'Cancelar'}
                </Text>
              </TouchableOpacity>
            )}

            {/* Siguiente estado (Aceptar / Listo / Entregado) */}
            {nextState && (
              <TouchableOpacity
                style={[
                  styles.detalleAccionBtn,
                  styles.detalleNextBtn,
                  nextState === 'entregado' && { backgroundColor: COLORS.success },
                ]}
                onPress={() => {
                  onClose();
                  nextState === 'entregado'
                    ? onCodigoRetiro(pedido.id)
                    : onCambiarEstado(pedido.id, nextState);
                }}
              >
                <Text style={styles.detalleNextTxt}>
                  {nextLabel}{nextState !== 'entregado' ? ' →' : ''}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Cerrar */}
          <TouchableOpacity style={styles.detalleCerrarBtn} onPress={onClose}>
            <Text style={styles.detalleCerrarTxt}>Cerrar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const PedidosActivosScreen = ({ navigation, route }) => {
  const [pedidos, setPedidos]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [vistaGrid, setVistaGrid]   = useState(false);
  const [search, setSearch]         = useState('');

  // Modal cancelar con motivo
  const [cancelModal, setCancelModal]   = useState(false);
  const [cancelPedidoId, setCancelPedidoId] = useState(null);
  const [motivo, setMotivo]             = useState('');
  const [cancelando, setCancelando]     = useState(false);

  // Modal detalle pedido
  const [detalleModal, setDetalleModal]   = useState(false);
  const [pedidoDetalle, setPedidoDetalle] = useState(null);
  const [pedidoPendienteAbrir, setPedidoPendienteAbrir] = useState(route?.params?.pedidoId || null);

  // Modal código retiro cliente
  const [codigoModal, setCodigoModal]     = useState(false);
  const [codigoPedidoId, setCodigoPedidoId] = useState(null);
  const [codigoInput, setCodigoInput]     = useState('');
  const [codigoError, setCodigoError]     = useState('');
  const [confirmando, setConfirmando]     = useState(false);
  const flatListRef = useRef(null);
  const { bottom: bottomInset } = useLayoutInsets();
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      try {
        flatListRef.current?.scrollToLocation?.({ sectionIndex: 0, itemIndex: 0, animated: true, viewOffset: 0 });
      } catch (_) {}
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const pid = route?.params?.pedidoId;
    if (pid) setPedidoPendienteAbrir(pid);
  }, [route?.params?.pedidoId]);

  useEffect(() => {
    if (!pedidoPendienteAbrir || loading) return;
    const encontrado = pedidos.find(p => p.id === pedidoPendienteAbrir);
    if (encontrado) {
      setPedidoDetalle(encontrado);
      setDetalleModal(true);
      setPedidoPendienteAbrir(null);
      try { navigation.setParams?.({ pedidoId: undefined }); } catch {}
    } else {
      const pid = pedidoPendienteAbrir;
      setPedidoPendienteAbrir(null);
      try { navigation.setParams?.({ pedidoId: undefined }); } catch {}
      // Si el pedido ya no está activo (cancelado/entregado), abrir en Historial
      try { navigation.getParent()?.navigate('Historial', { pedidoId: pid }); } catch {}
    }
  }, [pedidoPendienteAbrir, loading, pedidos]);

  const fetchPedidos = async () => {
    try {
      const { data } = await pedidosAPI.activos();
      setPedidos(data.filter(p => ESTADOS_ACTIVOS.includes(p.estado)));
    } catch {
      // silencioso: se reintenta en el próximo tick
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const { connect, disconnect } = useSocket();

  useFocusEffect(useCallback(() => {
    fetchPedidos();
    const interval = setInterval(fetchPedidos, 15000);
    let socket;
    const setupSocket = async () => {
      socket = await connect();
      if (!socket) return;
      socket.on('pedido:nuevo', () => fetchPedidos());
      socket.on('pago:informado', () => fetchPedidos());
      socket.on('comprobante:subido', () => fetchPedidos());
      socket.on('pedido:editado', () => fetchPedidos());
      socket.on('reembolso:pendiente', () => fetchPedidos());
      socket.on('pedido:cancelado', (data) => {
        fetchPedidos();
        const detalle = data?.motivo ? ` Motivo: ${data.motivo}` : '';
        const reembolso = data?.reembolsoPendiente > 0
          ? ` Hay que devolver $${fp(data.reembolsoPendiente)} al cliente.`
          : '';
        Alert.alert(
          'Pedido cancelado',
          `El cliente canceló el pedido #${data?.numeroPedido || ''}.${detalle}${reembolso}`
        );
      });
    };
    setupSocket();
    return () => {
      clearInterval(interval);
      socket?.off('pedido:nuevo');
      socket?.off('pago:informado');
      socket?.off('pedido:cancelado');
      disconnect();
    };
  }, []));

  const confirmarPago = async (pedidoId) => {
    Alert.alert(
      'Confirmar pago',
      '¿Confirmás que recibiste la transferencia de este pedido?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, confirmar',
          onPress: async () => {
            try {
              await pagosAPI.confirmarManual(pedidoId);
              fetchPedidos();
              Alert.alert('✅ Pago confirmado', 'El cliente fue notificado.');
            } catch (err) {
              Alert.alert('Error', err.response?.data?.error || 'No se pudo confirmar el pago');
            }
          },
        },
      ]
    );
  };

  const avisarPago = async (pedidoId) => {
    try {
      await pedidosAPI.avisarPago(pedidoId);
      Alert.alert(
        'Aviso enviado',
        'Le avisamos al cliente que el pago no está confirmado y que no se puede entregar al delivery hasta acreditarlo.'
      );
      fetchPedidos();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo enviar el aviso');
    }
  };

  const onCambiarEstado = async (pedidoId, nuevoEstado) => {
    try {
      await pedidosAPI.cambiarEstado(pedidoId, nuevoEstado);
      fetchPedidos();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'No se pudo cambiar el estado');
    }
  };

  const abrirCodigoRetiro = (pedidoId) => {
    setCodigoPedidoId(pedidoId);
    setCodigoInput('');
    setCodigoError('');
    setCodigoModal(true);
  };

  const confirmarCodigoRetiro = async () => {
    if (codigoInput.trim().length < 4) {
      setCodigoError('Ingresá el código de 4 dígitos que muestra el cliente');
      return;
    }
    setConfirmando(true);
    setCodigoError('');
    try {
      await pedidosAPI.cambiarEstado(codigoPedidoId, 'entregado', null, codigoInput.trim());
      setCodigoModal(false);
      fetchPedidos();
    } catch (err) {
      setCodigoError(err.response?.data?.error || 'Código incorrecto. Pedile al cliente que te muestre el número.');
    } finally {
      setConfirmando(false);
    }
  };

  const abrirCancelar = (pedidoId) => {
    setCancelPedidoId(pedidoId);
    setMotivo('');
    setCancelModal(true);
  };

  const confirmarCancelar = async () => {
    if (!motivo.trim()) {
      Alert.alert('Requerido', 'Ingresá el motivo de la cancelación');
      return;
    }
    setCancelando(true);
    try {
      await pedidosAPI.cambiarEstado(cancelPedidoId, 'cancelado', motivo.trim());
      setCancelModal(false);
      fetchPedidos();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo cancelar el pedido');
    } finally {
      setCancelando(false);
    }
  };

  const onRefresh = useCallback(() => { setRefreshing(true); fetchPedidos(); }, []);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  // ── Filtrar por búsqueda ─────────────────────────────────────────
  const q = search.trim().toLowerCase();
  const pedidosFiltrados = q
    ? pedidos.filter(p => {
        const nombre    = (p.cliente?.nombre || p.Cliente?.nombre || '').toLowerCase();
        const direccion = (p.direccionEntrega || '').toLowerCase();
        const numero    = String(p.numeroPedido || '');
        const pago      = (p.metodoPago || '').toLowerCase();
        const total     = String(p.total || '');
        return (
          numero.includes(q)    ||
          nombre.includes(q)    ||
          direccion.includes(q) ||
          pago.includes(q)      ||
          total.includes(q)
        );
      })
    : pedidos;

  // ── Agrupar pedidos en 4 secciones ──────────────────────────────
  const sinAceptar   = pedidosFiltrados.filter(p => p.estado === 'pendiente' && !p.programadoPara);
  const preparando   = pedidosFiltrados.filter(p => p.estado === 'preparando');
  const esperaRetiro = pedidosFiltrados.filter(p => p.estado === 'listo');
  const programados  = pedidosFiltrados.filter(p => p.estado === 'pendiente' && p.programadoPara);

  // En modo grilla agrupamos los items en pares para renderizar 2 columnas
  const SECCIONES = [
    { key: 'sinAceptar',   title: 'Sin aceptar',          icon: faBell,         color: '#E65100', bg: '#FFF3E0', rawData: sinAceptar },
    { key: 'preparacion',  title: 'Preparación',           icon: faBox,          color: '#1565C0', bg: '#E3F2FD', rawData: preparando },
    { key: 'espera',       title: 'En espera de retiro',   icon: faBox,          color: '#6A1B9A', bg: '#F3E5F5', rawData: esperaRetiro },
    { key: 'programados',  title: 'Programados',           icon: faCalendarDays, color: '#4338CA', bg: '#EEF2FF', rawData: programados },
  ]
    .filter(s => s.rawData.length > 0)
    .map(s => ({ ...s, data: vistaGrid ? toPairs(s.rawData) : s.rawData }));

  const listHeader = (
    <View style={styles.headerWrap}>
      {/* Fila título + conteo + toggle */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Pedidos activos</Text>
        {pedidos.length > 0 && (
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{pedidos.length}</Text>
          </View>
        )}
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleBtn, !vistaGrid && styles.toggleBtnActivo]}
            onPress={() => setVistaGrid(false)}
          >
            <FontAwesomeIcon icon={faList} size={15} color={!vistaGrid ? COLORS.white : COLORS.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, vistaGrid && styles.toggleBtnActivo]}
            onPress={() => setVistaGrid(true)}
          >
            <FontAwesomeIcon icon={faTableCells} size={15} color={vistaGrid ? COLORS.white : COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Buscador */}
      <View style={styles.searchRow}>
        <FontAwesomeIcon icon={faMagnifyingGlass} size={15} color={COLORS.gray} style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar por #pedido, cliente, dirección..."
          placeholderTextColor={COLORS.gray}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')} style={styles.searchClearBtn}>
            <Text style={styles.searchClearTxt}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Resultado de búsqueda */}
      {q.length > 0 && (
        <Text style={styles.searchResultTxt}>
          {pedidosFiltrados.length === 0
            ? 'Sin resultados'
            : `${pedidosFiltrados.length} pedido${pedidosFiltrados.length !== 1 ? 's' : ''} encontrado${pedidosFiltrados.length !== 1 ? 's' : ''}`}
        </Text>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <SectionList
        ref={flatListRef}
        sections={SECCIONES}
        keyExtractor={(item) => vistaGrid ? item[0].id : item.id}
        extraData={vistaGrid}
        ListHeaderComponent={listHeader}
        renderSectionHeader={({ section }) => (
          <View style={[styles.seccionHeader, { borderLeftColor: section.color }]}>
            <FontAwesomeIcon icon={section.icon} size={16} color={section.color} style={{ marginRight: 6 }} />
            <Text style={[styles.seccionTitulo, { color: section.color }]}>{section.title}</Text>
            <View style={[styles.seccionBadge, { backgroundColor: section.color }]}>
              <Text style={styles.seccionBadgeTxt}>{section.rawData.length}</Text>
            </View>
          </View>
        )}
        renderItem={({ item }) => {
          if (vistaGrid) {
            // item es un par [pedido1, pedido2?]
            return (
              <View style={styles.gridRow}>
                {item.map(p => (
                  <PedidoCardGrid
                    key={p.id}
                    pedido={p}
                    onVerDetalle={() => { setPedidoDetalle(p); setDetalleModal(true); }}
                  />
                ))}
                {/* Si el par tiene solo 1, rellena el hueco */}
                {item.length === 1 && <View style={styles.gridCardEmpty} />}
              </View>
            );
          }
          return (
            <PedidoCard
              pedido={item}
              onCambiarEstado={onCambiarEstado}
              onCancelar={() => abrirCancelar(item.id)}
              onCodigoRetiro={abrirCodigoRetiro}
              onChat={(canal) => navigation.navigate('Chat', { pedidoId: item.id, numeroPedido: item.numeroPedido, canal, titulo: canal === 'comercio_delivery' ? 'Delivery' : 'Cliente' })}
              onVerDetalle={() => { setPedidoDetalle(item); setDetalleModal(true); }}
            />
          );
        }}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>✅</Text>
            <Text style={styles.emptyTitle}>No hay pedidos activos</Text>
            <Text style={styles.emptySubtitle}>Se actualizan automáticamente</Text>
          </View>
        }
      />

      {/* Modal detalle del pedido */}
      <ModalDetallePedido
        pedido={pedidoDetalle}
        visible={detalleModal}
        onClose={() => setDetalleModal(false)}
        onCambiarEstado={onCambiarEstado}
        onCancelar={() => pedidoDetalle && abrirCancelar(pedidoDetalle.id)}
        onCodigoRetiro={abrirCodigoRetiro}
        onConfirmarPago={confirmarPago}
        onAvisarPago={avisarPago}
        onChat={(canal) => pedidoDetalle && navigation.navigate('Chat', {
          pedidoId: pedidoDetalle.id,
          numeroPedido: pedidoDetalle.numeroPedido,
          canal,
          titulo: canal === 'comercio_delivery' ? 'Delivery' : 'Cliente',
        })}
      />

      {/* Modal código retiro cliente */}
      <Modal visible={codigoModal} animationType="slide" transparent onRequestClose={() => setCodigoModal(false)}>
        <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Verificar retiro</Text>
            <Text style={styles.modalHint}>Pedile al cliente que te muestre el código de 4 dígitos en su celular.</Text>
            <TextInput
              style={[styles.codigoModalInput, codigoError && { borderColor: COLORS.error }]}
              placeholder="Código del cliente"
              placeholderTextColor={COLORS.gray}
              value={codigoInput}
              onChangeText={v => { setCodigoInput(v.replace(/\D/g, '')); setCodigoError(''); }}
              keyboardType="number-pad"
              maxLength={4}
              autoFocus
            />
            {codigoError ? <Text style={styles.codigoErrorTxt}>{codigoError}</Text> : null}
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setCodigoModal(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, { backgroundColor: COLORS.success }, confirmando && { opacity: 0.6 }]}
                onPress={confirmarCodigoRetiro}
                disabled={confirmando}
              >
                <Text style={styles.modalConfirmTxt}>{confirmando ? 'Verificando...' : 'Confirmar ✓'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal cancelar con motivo */}
      <Modal visible={cancelModal} animationType="slide" transparent onRequestClose={() => setCancelModal(false)}>
        <KeyboardAvoidingView behavior="padding" style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Cancelar pedido</Text>
            <Text style={styles.modalHint}>Explicá el motivo. El cliente verá este mensaje.</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ej: No tenemos ingredientes disponibles, nos quedamos sin stock..."
              placeholderTextColor={COLORS.gray}
              value={motivo}
              onChangeText={setMotivo}
              multiline
              numberOfLines={3}
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setCancelModal(false)}>
                <Text style={styles.modalCancelTxt}>Volver</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, cancelando && { opacity: 0.6 }]}
                onPress={confirmarCancelar}
                disabled={cancelando}
              >
                <Text style={styles.modalConfirmTxt}>{cancelando ? 'Cancelando...' : 'Confirmar'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: COLORS.background },
  center:      { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerWrap:  { backgroundColor: COLORS.white, paddingBottom: 12, elevation: 2 },
  header:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10, gap: 12 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary },
  countBadge:  { backgroundColor: COLORS.primary, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 2 },
  countText:   { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  // Buscador
  searchRow:       { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, backgroundColor: COLORS.background, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: COLORS.grayMid },
  searchInput:     { flex: 1, height: 42, fontSize: 14, color: COLORS.textPrimary },
  searchClearBtn:  { padding: 6 },
  searchClearTxt:  { fontSize: 14, color: COLORS.textSecondary, fontWeight: '700' },
  searchResultTxt: { fontSize: 12, color: COLORS.textSecondary, marginTop: 8, marginHorizontal: 20, fontStyle: 'italic' },
  list:        { paddingHorizontal: 16, paddingBottom: 24 },
  // Toggle lista/grilla
  toggleRow:       { flexDirection: 'row', gap: 4, marginLeft: 'auto' },
  toggleBtn:       { width: 32, height: 32, borderRadius: 8, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.grayLight },
  toggleBtnActivo: { backgroundColor: COLORS.primary },
  // Sección headers
  seccionHeader:    { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, marginBottom: 10, paddingLeft: 12, borderLeftWidth: 4, borderRadius: 2 },
  seccionTitulo:    { flex: 1, fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
  seccionBadge:     { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  seccionBadgeTxt:  { color: '#fff', fontSize: 12, fontWeight: '800' },
  // Vista grilla
  gridRow:          { flexDirection: 'row', gap: 12, marginBottom: 12 },
  gridCard:         { flex: 1, backgroundColor: COLORS.white, borderRadius: 16, padding: 12, elevation: 2, minHeight: 130, justifyContent: 'space-between' },
  gridCardEmpty:    { flex: 1 },
  gridEstadoBadge:  { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginBottom: 6 },
  gridEstadoTxt:    { fontSize: 11, fontWeight: '700' },
  gridNum:          { fontSize: 17, fontWeight: '900', color: COLORS.textPrimary, marginBottom: 2 },
  gridCliente:      { fontSize: 12, color: COLORS.textSecondary, marginBottom: 2 },
  gridHora:         { fontSize: 11, color: COLORS.gray },
  gridFooter:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  gridTotal:        { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  gridTipo:         { fontSize: 16 },
  card:        { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 14, elevation: 2 },
  cardTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  cardNum:     { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  cardFecha:   { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  estadoBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  estadoText:  { fontSize: 12, fontWeight: '700' },
  clienteRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  clienteNombre: { fontSize: 14, color: COLORS.textSecondary },
  detalle:        { fontSize: 13, color: COLORS.textPrimary, marginBottom: 2 },
  variantesDetalle:    { paddingLeft: 20, marginBottom: 4 },
  varianteDetalleText: { fontSize: 12, color: COLORS.textSecondary },
  itemsPreview:{ fontSize: 13, color: COLORS.textSecondary, marginBottom: 8, fontStyle: 'italic' },
  cardFooter:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.grayLight },
  cardTotal:   { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  metodoPago:  { fontSize: 13, color: COLORS.textSecondary, textTransform: 'capitalize' },
  pagoBadge:   { backgroundColor: '#FFF3CD', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  pagoBadgeTxt:{ fontSize: 10, fontWeight: '700', color: '#856404' },
  verDetalleTxt: { fontSize: 12, color: COLORS.primary, fontWeight: '700' },
  actionsRow:  { flexDirection: 'row', gap: 8, marginTop: 12 },
  actionBtn:   { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  chatBtn:     { backgroundColor: COLORS.primary + '15', flex: 0, paddingHorizontal: 14 },
  cancelBtn:   { backgroundColor: '#FFF0F0', borderWidth: 1, borderColor: COLORS.error },
  cancelBtnText: { color: COLORS.error, fontWeight: '700', fontSize: 13 },
  nextBtn:     { backgroundColor: COLORS.primary },
  nextBtnText: { color: COLORS.white, fontWeight: '700' },
  retiroBadge:    { backgroundColor: '#E8F5E9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, flexDirection: 'row', alignItems: 'center' },
  retiroBadgeTxt: { fontSize: 11, fontWeight: '700', color: '#388E3C' },
  tiempoTxt:   { fontSize: 12, color: '#F59E0B', fontWeight: '700', marginBottom: 6 },
  encargueBox: { backgroundColor: '#EEF2FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 8, alignSelf: 'flex-start', borderLeftWidth: 3, borderLeftColor: '#6366F1' },
  encargueTxt: { fontSize: 12, color: '#4338CA', fontWeight: '700' },
  codigoBox:   { backgroundColor: '#FFF8E1', borderRadius: 10, padding: 12, marginTop: 12, borderLeftWidth: 3, borderLeftColor: '#F59E0B', alignItems: 'center' },
  codigoLabel: { fontSize: 11, fontWeight: '700', color: '#92400E', textTransform: 'uppercase', marginBottom: 4 },
  codigoCodigo:{ fontSize: 36, fontWeight: '900', color: '#92400E', letterSpacing: 8 },
  codigoHint:  { fontSize: 11, color: '#B45309', marginTop: 4, textAlign: 'center' },
  empty:       { alignItems: 'center', paddingTop: 80 },
  emptyEmoji:  { fontSize: 52 },
  emptyTitle:  { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary, marginTop: 14 },
  emptySubtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6 },
  // Modal detalle pedido
  detalleOverlay:     { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  detalleBox:         { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '90%' },
  detalleHandle:      { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.grayMid, alignSelf: 'center', marginBottom: 16 },
  detalleHeader:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  detalleNum:         { fontSize: 22, fontWeight: '900', color: COLORS.primary },
  detalleFecha:       { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  detalleSeccion:     { marginBottom: 16, padding: 12, backgroundColor: COLORS.background, borderRadius: 12 },
  detalleSectionTitle:{ fontSize: 11, fontWeight: '800', color: COLORS.textSecondary, letterSpacing: 0.8, marginBottom: 8 },
  detalleValor:       { fontSize: 15, fontWeight: '600', color: COLORS.textPrimary },
  detalleValorSub:    { fontSize: 13, color: COLORS.textSecondary, marginTop: 4 },
  detalleItem:        { marginBottom: 10 },
  detalleItemRow:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detalleItemCant:    { fontSize: 14, fontWeight: '800', color: COLORS.primary, minWidth: 28 },
  detalleItemNom:     { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  detalleItemPrecio:  { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  detalleVariantes:   { paddingLeft: 36, marginTop: 4 },
  detalleVarianteTxt: { fontSize: 12, color: COLORS.textSecondary },
  detalleObsTxt:      { fontSize: 12, color: '#6366F1', marginTop: 4, paddingLeft: 36 },
  detalleResumenRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  detalleResumenLabel:{ fontSize: 14, color: COLORS.textSecondary },
  detalleResumenVal:  { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  // Acciones dentro del modal detalle
  detalleAcciones:    { flexDirection: 'row', gap: 8, marginTop: 14 },
  detalleAccionBtn:   { flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  detalleChatBtn:     { flex: 0, paddingHorizontal: 16, backgroundColor: COLORS.primary + '15' },
  detalleValorRow:    { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  detalleCancelBtn:   { backgroundColor: '#FFF0F0', borderWidth: 1, borderColor: COLORS.error },
  detalleCancelTxt:   { color: COLORS.error, fontWeight: '700', fontSize: 13 },
  detalleNextBtn:     { backgroundColor: COLORS.primary },
  detalleNextTxt:     { color: COLORS.white, fontWeight: '800', fontSize: 14 },
  alertaPagoBox:    { backgroundColor: '#FEF3C7', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#FDE68A' },
  alertaPagoTxt:    { fontSize: 12, color: '#92400E', fontWeight: '700', lineHeight: 17 },
  comprobanteBtn:   { backgroundColor: COLORS.primary + '15', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 12, marginBottom: 8, alignItems: 'center' },
  comprobanteBtnTxt:{ fontSize: 13, fontWeight: '800', color: COLORS.primary },
  comprobanteImg:   { width: '100%', height: 170, borderRadius: 10, backgroundColor: COLORS.background, marginBottom: 8 },
  sinComprobanteTxt:{ fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic' },
  avisarPagoBtn:    { backgroundColor: '#FEF3C7', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 12, alignItems: 'center', marginBottom: 10, borderWidth: 1, borderColor: '#FBBF24' },
  avisarPagoBtnTxt: { fontSize: 13, fontWeight: '800', color: '#92400E' },
  detalleCerrarBtn:   { marginTop: 10, paddingVertical: 12, borderRadius: 14, alignItems: 'center', borderWidth: 1, borderColor: COLORS.grayMid },
  detalleCerrarTxt:   { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  // Modal código retiro
  codigoModalInput: { borderWidth: 2, borderColor: COLORS.grayMid, borderRadius: 12, padding: 14, fontSize: 32, fontWeight: '900', color: COLORS.textPrimary, textAlign: 'center', letterSpacing: 14, marginBottom: 6 },
  codigoErrorTxt:   { fontSize: 13, color: COLORS.error, fontWeight: '600', textAlign: 'center', marginBottom: 10 },
  // Modal cancelar
  modalOverlay:    { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalTitle:      { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  modalHint:       { fontSize: 13, color: COLORS.textSecondary, marginBottom: 14 },
  modalInput:      { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, padding: 14, fontSize: 14, color: COLORS.textPrimary, minHeight: 90, textAlignVertical: 'top', marginBottom: 16 },
  modalBtns:       { flexDirection: 'row', gap: 12 },
  modalCancelBtn:  { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid },
  modalCancelTxt:  { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  modalConfirmBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, backgroundColor: COLORS.error },
  modalConfirmTxt: { fontSize: 15, fontWeight: '800', color: COLORS.white },
});

export default PedidosActivosScreen;
