import React from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Modal, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, fp, labelPago } from '../../constants';
import { useAuth } from '../../context/AuthContext';

const ESTADO_CONFIG = {
  programado:  { label: 'Programado',  color: '#7C3AED', bg: '#EDE9FE' },
  pendiente:   { label: 'Pendiente',   color: '#FF9800', bg: '#FFF3E0' },
  preparando:  { label: 'Preparando',  color: '#2196F3', bg: '#E3F2FD' },
  listo:       { label: 'Listo',       color: '#9C27B0', bg: '#F3E5F5' },
  en_entrega:  { label: 'En camino',   color: '#00BCD4', bg: '#E0F7FA' },
  entregado:   { label: 'Entregado',   color: '#4CAF50', bg: '#E8F5E9' },
  cancelado:   { label: 'Cancelado',   color: '#9E9E9E', bg: '#F5F5F5' },
};

const formatFecha = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const formatVariantes = (variantes) => {
  if (!variantes || !Array.isArray(variantes) || variantes.length === 0) return null;
  return variantes.map(v => {
    const nombre = v.nombre || v.variante || v.opcion || '';
    const cant = v.cantidad != null ? ` x${v.cantidad}` : '';
    return `${nombre}${cant}`.trim();
  }).filter(Boolean).join(', ');
};

const InfoRow = ({ label, value }) => {
  if (!value && value !== 0) return null;
  return (
    <View style={s.infoRow}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
  );
};

export default function PedidoDetalleModal({ visible, pedido, onClose, actionLabel, onAction, ocultarReembolso = false }) {
  const { bottom } = useSafeAreaInsets();
  const { user } = useAuth();
  const esCliente = user?.rol === 'cliente';
  if (!pedido) return null;
  const cfg = ESTADO_CONFIG[pedido.estado] || ESTADO_CONFIG.pendiente;
  const detalles = pedido.detalles || [];
  const comercioNombre = pedido.Comercio?.nombre || pedido.comercio?.nombre;
  const clienteNombre = pedido.cliente?.nombre || pedido.Cliente?.nombre;
  const clienteTel = pedido.cliente?.telefono || pedido.Cliente?.telefono;
  const deliveryNombre = pedido.delivery?.nombre || pedido.Delivery?.nombre;
  const subtotal = parseFloat(pedido.subtotal) || 0;
  const costoEnvio = parseFloat(pedido.costoEnvio) || 0;
  const descuento = parseFloat(pedido.descuento) || 0;
  const comision = parseFloat(pedido.comision) || 0;
  const total = parseFloat(pedido.total) || 0;
  const metodoPago = labelPago ? labelPago(pedido.metodoPago, pedido.billetera) : (pedido.metodoPago === 'efectivo' ? 'Efectivo' : 'Transferencia');
  const tipoEntrega = pedido.tipoEntrega === 'retiro' ? 'Retiro en local' : 'Delivery';
  const pagoEstado = pedido.pagoEstado;
  const pagoEstadoLabel = pagoEstado === 'pagado' ? '✅ Confirmado'
    : pagoEstado === 'informado' ? '📩 Transferencia informada'
    : pagoEstado === 'rechazado' ? '❌ Rechazado'
    : '⏳ Pendiente';
  const reembolsoPendiente = parseFloat(pedido.reembolsoPendiente) || 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={[s.sheet, { paddingBottom: 24 + bottom }]}>
          <View style={s.handle} />
          <View style={s.headerRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={s.titulo}>
                {esCliente ? 'Detalle del pedido' : `Pedido #${pedido.numeroPedido || pedido.id?.slice(0, 8)}`}
              </Text>
              {comercioNombre ? <Text style={s.subtitulo}>{comercioNombre}</Text> : null}
              <Text style={s.fecha}>{formatFecha(pedido.createdAt)}</Text>
            </View>
            <View style={[s.badge, { backgroundColor: cfg.bg }]}>
              <Text style={[s.badgeText, { color: cfg.color }]}>{cfg.label}</Text>
            </View>
          </View>

          <FlatList
            data={detalles}
            keyExtractor={(d, i) => d.id || String(i)}
            style={s.itemsList}
            renderItem={({ item }) => {
              const variantesTxt = formatVariantes(item.variantes);
              const cantidad = parseFloat(item.cantidad);
              const cantTxt = Number.isInteger(cantidad) ? String(cantidad) : cantidad.toFixed(3).replace(/\.?0+$/, '');
              const lineaTotal = parseFloat(item.subtotal ?? (parseFloat(item.precioUnitario) * cantidad));
              return (
                <View style={s.itemRow}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={s.itemNombre}>{cantTxt} x {item.nombreProducto}</Text>
                    {variantesTxt ? <Text style={s.itemMeta}>{variantesTxt}</Text> : null}
                    {item.observaciones ? <Text style={s.itemObs}>Nota: {item.observaciones}</Text> : null}
                  </View>
                  <Text style={s.itemPrecio}>${fp(lineaTotal)}</Text>
                </View>
              );
            }}
            ListEmptyComponent={<Text style={s.itemMeta}>Sin items</Text>}
          />

          <View style={s.divider} />
          <View style={s.row}><Text style={s.rowLabel}>Subtotal</Text><Text style={s.rowValue}>${fp(subtotal)}</Text></View>
          <View style={s.row}><Text style={s.rowLabel}>Envío</Text><Text style={s.rowValue}>{costoEnvio > 0 ? `$${fp(costoEnvio)}` : 'Gratis'}</Text></View>
          {comision > 0 && <View style={s.row}><Text style={s.rowLabel}>Comisión servicio</Text><Text style={s.rowValue}>${fp(comision)}</Text></View>}
          {descuento > 0 && <View style={s.row}><Text style={s.rowLabel}>Descuento</Text><Text style={[s.rowValue, { color: COLORS.success || '#2E7D32' }]}>-${fp(descuento)}</Text></View>}
          <View style={[s.row, s.totalRow]}><Text style={s.totalLabel}>Total</Text><Text style={s.totalValue}>${fp(total)}</Text></View>

          <View style={s.divider} />
          <InfoRow label="Entrega" value={tipoEntrega} />
          <InfoRow label="Pago" value={metodoPago} />
          {pedido.metodoPago === 'transferencia' ? <InfoRow label="Estado pago" value={pagoEstadoLabel} /> : null}
          {reembolsoPendiente > 0 && !ocultarReembolso ? (
            <View style={s.alertaBox}>
              <Text style={s.alertaTxt}>⚠️ Devolución pendiente al cliente: ${fp(reembolsoPendiente)}</Text>
            </View>
          ) : null}
          {pedido.alertaPagoEn && pedido.metodoPago === 'transferencia' && pagoEstado !== 'pagado' ? (
            <View style={s.alertaBox}>
              <Text style={s.alertaTxt}>⚠️ Ya se avisó al cliente que el pago no está confirmado.</Text>
            </View>
          ) : null}
          {pedido.comprobanteUrl ? (
            <TouchableOpacity
              style={s.comprobanteBtn}
              onPress={() => { Linking.openURL(pedido.comprobanteUrl).catch(() => {}); }}
            >
              <Text style={s.comprobanteBtnTxt}>
                🧾 Ver comprobante de pago{(parseFloat(pedido.comprobanteMonto) || 0) > 0 ? ` ($${fp(pedido.comprobanteMonto)})` : ''}
              </Text>
            </TouchableOpacity>
          ) : null}
          <InfoRow label="Dirección" value={pedido.direccionEntrega} />
          {clienteNombre ? <InfoRow label="Cliente" value={clienteTel ? `${clienteNombre} (${clienteTel})` : clienteNombre} /> : null}
          {deliveryNombre ? (
            <InfoRow
              label="Repartidor"
              value={esCliente
                ? deliveryNombre
                : (pedido.deliveryId ? `${deliveryNombre} (ID: ${String(pedido.deliveryId).slice(0,8)})` : deliveryNombre)}
            />
          ) : null}
          {!esCliente && !deliveryNombre && pedido.deliveryId ? <InfoRow label="Repartidor ID" value={String(pedido.deliveryId)} /> : null}
          {pedido.programadoPara ? <InfoRow label="Programado" value={formatFecha(pedido.programadoPara)} /> : null}
          {pedido.horaEntregaReal ? <InfoRow label="Entregado" value={formatFecha(pedido.horaEntregaReal)} /> : null}
          {pedido.motivoCancelacion ? <InfoRow label="Motivo cancelación" value={pedido.motivoCancelacion} /> : null}
          {pedido.notas ? <InfoRow label="Notas" value={pedido.notas} /> : null}

          {actionLabel && onAction ? (
            <TouchableOpacity style={s.actionBtn} onPress={() => onAction(pedido)}>
              <Text style={s.actionBtnTxt}>{actionLabel}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={s.closeBtn} onPress={onClose}>
            <Text style={s.closeBtnTxt}>Cerrar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay:   { flex: 1, backgroundColor: '#00000066', justifyContent: 'flex-end' },
  sheet:     { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 8, maxHeight: '90%' },
  handle:    { width: 40, height: 4, backgroundColor: COLORS.grayMid, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  titulo:    { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  subtitulo: { fontSize: 14, color: COLORS.textSecondary, marginTop: 2 },
  fecha:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  badge:     { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  itemsList: { maxHeight: 260 },
  itemRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  itemNombre:{ fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  itemMeta:  { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  itemObs:   { fontSize: 12, color: COLORS.textSecondary, fontStyle: 'italic', marginTop: 2 },
  itemPrecio:{ fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  divider:   { height: 1, backgroundColor: COLORS.grayLight, marginVertical: 10 },
  row:       { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  rowLabel:  { fontSize: 14, color: COLORS.textSecondary },
  rowValue:  { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  totalRow:  { marginTop: 4 },
  totalLabel:{ fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  totalValue:{ fontSize: 16, fontWeight: '800', color: COLORS.primary },
  infoRow:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  infoLabel: { fontSize: 13, color: COLORS.textSecondary, marginRight: 12, flexShrink: 0 },
  infoValue: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '500', flex: 1, textAlign: 'right' },
  alertaBox: { backgroundColor: '#FEF3C7', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#FDE68A' },
  alertaTxt: { fontSize: 12, color: '#92400E', fontWeight: '600', lineHeight: 17 },
  comprobanteBtn: { backgroundColor: COLORS.primary + '15', borderRadius: 10, paddingVertical: 11, paddingHorizontal: 12, marginBottom: 10, alignItems: 'center' },
  comprobanteBtnTxt: { fontSize: 13, fontWeight: '800', color: COLORS.primary },
  actionBtn:    { marginTop: 14, backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  actionBtnTxt: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  closeBtn:    { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
  closeBtnTxt: { fontSize: 14, color: COLORS.textSecondary, fontWeight: '600' },
});
