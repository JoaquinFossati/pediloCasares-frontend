import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity,
  ActivityIndicator, Modal, TextInput, Alert, ScrollView,
  KeyboardAvoidingView, Platform, DeviceEventEmitter,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import { useFocusEffect } from '@react-navigation/native';
import { walletAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const formatMonto = (tipo, monto) => {
  const n = fp(monto);
  return tipo === 'credito' ? `+$${n}` : `-$${n}`;
};

const formatFecha = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
};

const SaldoRow = ({ nombre, saldo, aliasRetiro, rol, onAjuste }) => (
  <TouchableOpacity style={styles.saldoRow} onPress={onAjuste} activeOpacity={0.75}>
    <View style={{ flex: 1 }}>
      <Text style={styles.saldoNombre}>{nombre}</Text>
      <Text style={styles.saldoRol}>{rol}</Text>
      {aliasRetiro ? (
        <Text style={styles.saldoAlias}>📲 {aliasRetiro}</Text>
      ) : (
        <Text style={[styles.saldoAlias, { color: COLORS.warning }]}>⚠️ Sin alias</Text>
      )}
    </View>
    <View style={styles.saldoRight}>
      <Text style={[styles.saldoVal, saldo < 0 && { color: COLORS.error }]}>
        ${fp(saldo)}
      </Text>
      <Text style={styles.saldoAjusteHint}>Tocar para ajustar</Text>
    </View>
  </TouchableOpacity>
);

const BilleteraAdminScreen = ({ navigation }) => {
  const [data, setData]             = useState(null);
  const [retiros, setRetiros]       = useState([]);
  const [loading, setLoading]       = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filtroMov, setFiltroMov]   = useState('todos');
  const [seccionesAbiertas, setSeccionesAbiertas] = useState({
    comerciantes: false,
    deliverys: false,
  });
  const toggleSeccion = (key) => setSeccionesAbiertas((prev) => ({ ...prev, [key]: !prev[key] }));
  const scrollRef = useRef(null);
  const { bottom: bottomInset } = useLayoutInsets();

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  // Modal ajuste de usuario
  const [modalVisible, setModalVisible]   = useState(false);
  const [ajusteUsuario, setAjusteUsuario] = useState(null);
  const [ajusteMonto, setAjusteMonto]     = useState('');
  const [ajusteDesc, setAjusteDesc]       = useState('');
  const [guardando, setGuardando]         = useState(false);

  // Modal retiro por socio
  const [retiroSocioVisible, setRetiroSocioVisible]   = useState(false);
  const [socioSeleccionado, setSocioSeleccionado]     = useState(null);
  const [montoRetiroSocio, setMontoRetiroSocio]       = useState('');
  const [cargandoRetiro, setCargandoRetiro]           = useState(false);

  // Modal gestión de socios
  const [gestionVisible, setGestionVisible]   = useState(false);
  const [socioEditando, setSocioEditando]     = useState(null); // null = nuevo
  const [socioNombre, setSocioNombre]         = useState('');
  const [socioAlias, setSocioAlias]           = useState('');
  const [socioPct, setSocioPct]               = useState('');
  const [guardandoSocio, setGuardandoSocio]   = useState(false);
  const [eliminandoId, setEliminandoId]       = useState(null);

  const fetchData = async () => {
    try {
      const { data: res } = await walletAPI.resumenAdmin();
      const retirosRes = await walletAPI.retirosAdmin().catch(() => ({ data: [] }));
      setData(res);
      setRetiros(retirosRes.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const confirmarRetiroPagado = (solicitud) => {
    Alert.alert(
      'Marcar retiro como pagado',
      `¿Ya transferiste $${fp(solicitud.monto)} a ${solicitud.alias} (${solicitud.usuario?.nombre || 'usuario'})?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sí, pagado',
          onPress: async () => {
            try {
              await walletAPI.pagarRetiro(solicitud.id);
              fetchData();
              Alert.alert('✅ Retiro pagado', 'Se notificó al usuario que el retiro fue pagado.');
            } catch (err) {
              Alert.alert('Error', err.response?.data?.error || 'No se pudo marcar como pagado');
            }
          },
        },
      ]
    );
  };

  const rechazarSolicitudRetiro = (solicitud) => {
    Alert.alert(
      'Rechazar retiro',
      `¿Rechazar la solicitud de $${fp(solicitud.monto)} de ${solicitud.usuario?.nombre || 'usuario'}? Se le devuelve el saldo a su billetera.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Rechazar',
          style: 'destructive',
          onPress: async () => {
            try {
              await walletAPI.rechazarRetiro(solicitud.id);
              fetchData();
              Alert.alert('Retiro rechazado', 'Se devolvió el saldo a la billetera del usuario.');
            } catch (err) {
              Alert.alert('Error', err.response?.data?.error || 'No se pudo rechazar el retiro');
            }
          },
        },
      ]
    );
  };

  useFocusEffect(useCallback(() => { fetchData(); }, []));
  const onRefresh = useCallback(() => { setRefreshing(true); fetchData(); }, []);

  // ── Ajuste ────────────────────────────────────────────────────────────────
  const abrirAjuste = (usuario) => {
    setAjusteUsuario(usuario);
    setAjusteMonto('');
    setAjusteDesc('');
    setModalVisible(true);
  };

  const confirmarAjuste = async () => {
    const monto = parseFloat(ajusteMonto);
    if (isNaN(monto) || monto === 0) return Alert.alert('Error', 'Ingresá un monto válido');
    if (!ajusteDesc.trim()) return Alert.alert('Error', 'Ingresá una descripción');
    setGuardando(true);
    try {
      await walletAPI.ajuste({ usuarioId: ajusteUsuario.id, monto, descripcion: ajusteDesc.trim() });
      setModalVisible(false);
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo aplicar el ajuste');
    } finally {
      setGuardando(false);
    }
  };

  // ── Retiro por socio ──────────────────────────────────────────────────────
  const abrirRetiroSocio = (socio) => {
    setSocioSeleccionado(socio);
    setMontoRetiroSocio('');
    setRetiroSocioVisible(true);
  };

  const confirmarRetiroSocio = async () => {
    const monto = parseFloat(montoRetiroSocio);
    if (!monto || monto <= 0) return Alert.alert('Error', 'Ingresá un monto válido mayor a $0');
    setCargandoRetiro(true);
    try {
      const { data: res } = await walletAPI.retirarSocio({ socioId: socioSeleccionado.id, monto });
      setData(prev => prev ? { ...prev, saldoAdmin: res.saldoNuevo } : prev);
      setRetiroSocioVisible(false);
      fetchData();
      Alert.alert('✅ Retiro registrado', res.mensaje);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo procesar el retiro');
    } finally {
      setCargandoRetiro(false);
    }
  };

  // ── Gestión de socios ─────────────────────────────────────────────────────
  const abrirNuevoSocio = () => {
    setSocioEditando(null);
    setSocioNombre('');
    setSocioAlias('');
    setSocioPct('');
    setGestionVisible(true);
  };

  const abrirEditarSocio = (socio) => {
    setSocioEditando(socio);
    setSocioNombre(socio.nombre);
    setSocioAlias(socio.alias);
    setSocioPct(String(socio.porcentaje));
    setGestionVisible(true);
  };

  const confirmarGuardarSocio = async () => {
    if (!socioNombre.trim()) return Alert.alert('Error', 'Ingresá el nombre del socio');
    if (!socioAlias.trim())  return Alert.alert('Error', 'Ingresá el alias de retiro');
    const pct = parseFloat(socioPct);
    if (isNaN(pct) || pct <= 0 || pct > 100) return Alert.alert('Error', 'El porcentaje debe estar entre 1 y 100');
    setGuardandoSocio(true);
    try {
      await walletAPI.guardarSocio({
        id:         socioEditando?.id,
        nombre:     socioNombre.trim(),
        alias:      socioAlias.trim(),
        porcentaje: pct,
      });
      setGestionVisible(false);
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar el socio');
    } finally {
      setGuardandoSocio(false);
    }
  };

  const pedirEliminarSocio = (socio) => {
    Alert.alert(
      'Eliminar socio',
      `¿Eliminar a ${socio.nombre} de los socios de retiro?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar', style: 'destructive',
          onPress: async () => {
            setEliminandoId(socio.id);
            try {
              await walletAPI.eliminarSocio(socio.id);
              fetchData();
            } catch (err) {
              Alert.alert('Error', err.response?.data?.error || 'No se pudo eliminar');
            } finally {
              setEliminandoId(null);
            }
          },
        },
      ]
    );
  };

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  const socios       = data?.socios       || [];
  const comerciantes = data?.comerciantes || [];
  const deliverys    = data?.deliverys    || [];
  const saldoAdmin   = data?.saldoAdmin   ?? 0;
  const retirosPendientes = retiros.filter(r => r.estado === 'pendiente').length;

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <ScrollView keyboardShouldPersistTaps="handled"
        ref={scrollRef}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        contentContainerStyle={styles.scroll}
      >
        {/* Mi billetera (Admin) */}
        <View style={styles.adminCard}>
          <Text style={styles.adminCardLabel}>Mi billetera (Admin)</Text>
          <Text style={styles.adminCardMonto}>${fp(saldoAdmin)}</Text>
          <Text style={styles.adminCardHint}>Retirá usando los socios configurados abajo</Text>
        </View>

        {/* Retiros solicitados por comerciantes / deliverys */}
        <View style={styles.seccionHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Text style={styles.seccion}>Retiros solicitados</Text>
            {retirosPendientes > 0 && (
              <View style={styles.pendingCount}>
                <Text style={styles.pendingCountTxt}>{retirosPendientes} pendiente{retirosPendientes === 1 ? '' : 's'}</Text>
              </View>
            )}
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('RetirosSolicitados')}>
            <Text style={styles.addBtnTxt}>Ver todas ›</Text>
          </TouchableOpacity>
        </View>
        {retiros.length === 0 ? (
          <View style={styles.emptySocios}>
            <Text style={styles.emptySociosTxt}>No hay solicitudes de retiro.</Text>
          </View>
        ) : (
          retiros.map(r => {
            const pendiente = r.estado === 'pendiente';
            const estadoCfg = r.estado === 'pagado'
              ? { label: 'Pagado', color: COLORS.success }
              : r.estado === 'rechazado'
                ? { label: 'Rechazado', color: COLORS.error }
                : { label: 'Pendiente', color: COLORS.warning };
            const rolLabel = r.usuario?.rol === 'comerciante' ? 'Comerciante' : r.usuario?.rol === 'delivery' ? 'Delivery' : (r.usuario?.rol || '');
            return (
              <View key={r.id} style={styles.retiroCard}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => navigation.navigate('RetiroPago', { retiroId: r.id })}
                >
                  <View style={styles.retiroTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.retiroNombre}>
                        {r.usuario?.nombre || 'Usuario'} <Text style={styles.retiroRol}>· {rolLabel}</Text>
                      </Text>
                      <Text style={styles.retiroAlias}>📲 {r.alias}</Text>
                      <Text style={styles.retiroFecha}>{formatFecha(r.createdAt)}</Text>
                      {r.estado === 'rechazado' && r.motivoRechazo ? (
                        <Text style={styles.retiroMotivo}>Motivo: {r.motivoRechazo}</Text>
                      ) : null}
                      <Text style={styles.retiroDetalleHint}>Ver detalle y datos para transferir ›</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <Text style={styles.retiroMonto}>${fp(r.monto)}</Text>
                      <View style={[styles.retiroBadge, { backgroundColor: estadoCfg.color + '20' }]}>
                        <Text style={[styles.retiroBadgeTxt, { color: estadoCfg.color }]}>{estadoCfg.label}</Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
                {pendiente && (
                  <View style={styles.retiroBtns}>
                    <TouchableOpacity style={styles.retiroPagarBtn} onPress={() => confirmarRetiroPagado(r)}>
                      <Text style={styles.retiroPagarTxt}>✓ Marcar pagado</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.retiroRechazarBtn} onPress={() => rechazarSolicitudRetiro(r)}>
                      <Text style={styles.retiroRechazarTxt}>Rechazar</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* Socios */}
        <View style={styles.seccionHeader}>
          <Text style={styles.seccion}>Socios de retiro</Text>
          <TouchableOpacity style={styles.addBtn} onPress={abrirNuevoSocio}>
            <Text style={styles.addBtnTxt}>+ Agregar</Text>
          </TouchableOpacity>
        </View>

        {socios.length === 0 ? (
          <View style={styles.emptySocios}>
            <Text style={styles.emptySociosTxt}>
              No hay socios configurados. Agregá uno para poder retirar fondos.
            </Text>
          </View>
        ) : (
          socios.map(socio => (
            <View key={socio.id} style={styles.socioCard}>
              <View style={styles.socioInfo}>
                <Text style={styles.socioNombre}>{socio.nombre}</Text>
                <Text style={styles.socioAlias}>📲 {socio.alias}</Text>
                <View style={styles.socioPctRow}>
                  <View style={styles.pctBadge}>
                    <Text style={styles.pctBadgeTxt}>{socio.porcentaje}%</Text>
                  </View>
                  <Text style={styles.disponibleTxt}>
                    Disponible: <Text style={{ fontWeight: '800', color: COLORS.success }}>${fp(socio.disponible)}</Text>
                  </Text>
                </View>
              </View>
              <View style={styles.socioBtns}>
                <TouchableOpacity style={styles.socioRetirarBtn} onPress={() => abrirRetiroSocio(socio)}>
                  <Text style={styles.socioRetirarTxt}>↓ Retirar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.socioEditBtn} onPress={() => abrirEditarSocio(socio)}>
                  <Text style={styles.socioEditTxt}>✏️</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.socioDelBtn} onPress={() => pedirEliminarSocio(socio)} disabled={eliminandoId === socio.id}>
                  {eliminandoId === socio.id
                    ? <ActivityIndicator size="small" color={COLORS.error} />
                    : <Text style={styles.socioDelTxt}>🗑️</Text>
                  }
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

        {/* Comerciantes (plegable) */}
        <TouchableOpacity
          style={styles.collapsibleHeader}
          activeOpacity={0.8}
          onPress={() => toggleSeccion('comerciantes')}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.seccion}>Comerciantes</Text>
            <Text style={styles.collapsibleSub}>
              {comerciantes.length} comerciante{comerciantes.length === 1 ? '' : 's'} · saldo total ${fp(comerciantes.reduce((s, c) => s + (Number(c.saldo) || 0), 0))}
            </Text>
          </View>
          <Text style={styles.collapsibleChevron}>{seccionesAbiertas.comerciantes ? '▾' : '▸'}</Text>
        </TouchableOpacity>
        {seccionesAbiertas.comerciantes && (
          <View style={styles.collapsibleBody}>
            {comerciantes.length === 0 ? (
              <Text style={styles.emptySociosTxt}>No hay comerciantes registrados.</Text>
            ) : comerciantes.map(c => (
              <SaldoRow key={c.id} nombre={c.nombre} saldo={c.saldo} aliasRetiro={c.aliasRetiro} rol="Comerciante" onAjuste={() => abrirAjuste(c)} />
            ))}
          </View>
        )}

        {/* Deliverys (plegable) */}
        <TouchableOpacity
          style={styles.collapsibleHeader}
          activeOpacity={0.8}
          onPress={() => toggleSeccion('deliverys')}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.seccion}>Deliverys</Text>
            <Text style={styles.collapsibleSub}>
              {deliverys.length} delivery{deliverys.length === 1 ? '' : 's'} · saldo total ${fp(deliverys.reduce((s, d) => s + (Number(d.saldo) || 0), 0))}
            </Text>
          </View>
          <Text style={styles.collapsibleChevron}>{seccionesAbiertas.deliverys ? '▾' : '▸'}</Text>
        </TouchableOpacity>
        {seccionesAbiertas.deliverys && (
          <View style={styles.collapsibleBody}>
            {deliverys.length === 0 ? (
              <Text style={styles.emptySociosTxt}>No hay deliverys registrados.</Text>
            ) : deliverys.map(d => (
              <SaldoRow key={d.id} nombre={d.nombre} saldo={d.saldo} aliasRetiro={d.aliasRetiro} rol="Delivery" onAjuste={() => abrirAjuste(d)} />
            ))}
          </View>
        )}

        {/* Últimos movimientos del admin */}
        <Text style={[styles.seccion, { marginTop: 8 }]}>Mis movimientos</Text>
        <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtrosScroll}>
          {[
            { key: 'todos',     label: 'Todos' },
            { key: 'cobro',     label: 'Cobro Recibido' },
            { key: 'comercio',  label: 'Pago a Comercio' },
            { key: 'delivery',  label: 'Pago a Delivery' },
            { key: 'retiro',    label: 'Retiros' },
          ].map(f => (
            <TouchableOpacity
              key={f.key}
              style={[styles.filtroChip, filtroMov === f.key && styles.filtroChipActive]}
              onPress={() => setFiltroMov(f.key)}
            >
              <Text style={[styles.filtroTxt, filtroMov === f.key && styles.filtroTxtActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {(() => {
          const movs = (data?.movimientos || []).filter(m => {
            if (filtroMov === 'todos')    return true;
            if (filtroMov === 'cobro')    return m.concepto === 'pago_recibido';
            if (filtroMov === 'comercio') return m.concepto === 'comision' && m.tipo === 'debito' && m.descripcion?.toLowerCase().includes('comercio');
            if (filtroMov === 'delivery') return m.concepto === 'comision' && m.tipo === 'debito' && m.descripcion?.toLowerCase().includes('delivery');
            if (filtroMov === 'retiro')   return m.concepto === 'retiro';
            return true;
          });
          if (!movs.length) return <Text style={styles.sinMovs}>Sin movimientos en esta categoría</Text>;
          return movs.slice(0, 30).map(m => (
            <View key={m.id} style={styles.movRow}>
              <View style={styles.movInfo}>
                <Text style={styles.movDesc} numberOfLines={1}>{m.descripcion}</Text>
                <Text style={styles.movFecha}>{formatFecha(m.createdAt)}</Text>
              </View>
              <Text style={[styles.movMonto, { color: m.tipo === 'credito' ? COLORS.success : COLORS.error }]}>
                {formatMonto(m.tipo, m.monto)}
              </Text>
            </View>
          ));
        })()}
      </ScrollView>

      {/* ── Modal retiro por socio ─────────────────────────────────────────── */}
      <Modal visible={retiroSocioVisible} animationType="slide" transparent onRequestClose={() => setRetiroSocioVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Retirar — {socioSeleccionado?.nombre}</Text>
            <View style={styles.socioInfoModal}>
              <Text style={styles.socioInfoLine}>📲 {socioSeleccionado?.alias}</Text>
              <Text style={styles.socioInfoLine}>
                💰 Disponible:{' '}
                <Text style={{ fontWeight: '800', color: COLORS.success }}>
                  ${fp(socioSeleccionado?.disponible ?? 0)}
                </Text>
                {' '}({socioSeleccionado?.porcentaje}% de ${fp(saldoAdmin)})
              </Text>
            </View>
            <TextInput
              style={styles.modalInputBig}
              placeholder="Monto a retirar"
              placeholderTextColor={COLORS.gray}
              value={montoRetiroSocio}
              onChangeText={setMontoRetiroSocio}
              keyboardType="numeric"
              autoFocus
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setRetiroSocioVisible(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalConfirmBtn, { backgroundColor: COLORS.error }]} onPress={confirmarRetiroSocio} disabled={cargandoRetiro}>
                {cargandoRetiro
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.modalConfirmTxt}>Confirmar</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal gestión socio (crear/editar) ────────────────────────────── */}
      <Modal visible={gestionVisible} animationType="slide" transparent onRequestClose={() => setGestionVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>{socioEditando ? 'Editar socio' : 'Nuevo socio'}</Text>
            <Text style={styles.modalHint}>
              Configurá el nombre, alias de retiro y el porcentaje del saldo total al que tiene derecho este socio.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Nombre (ej: Joaquín)"
              placeholderTextColor={COLORS.gray}
              value={socioNombre}
              onChangeText={setSocioNombre}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Alias de retiro (ej: joakofossa.mp)"
              placeholderTextColor={COLORS.gray}
              value={socioAlias}
              onChangeText={setSocioAlias}
              autoCapitalize="none"
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Porcentaje (ej: 50)"
              placeholderTextColor={COLORS.gray}
              value={socioPct}
              onChangeText={setSocioPct}
              keyboardType="numeric"
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setGestionVisible(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={confirmarGuardarSocio} disabled={guardandoSocio}>
                {guardandoSocio
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.modalConfirmTxt}>Guardar</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Modal ajuste de usuario ──────────────────────────────────────── */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalOverlay}>
          <View style={[styles.modalBox, { paddingBottom: 24 + bottomInset }]}>
            <Text style={styles.modalTitle}>Ajuste — {ajusteUsuario?.nombre}</Text>
            <Text style={styles.modalHint}>Usá negativo para debitar, positivo para acreditar.</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Monto (ej: 5000 o -5000)"
              placeholderTextColor={COLORS.gray}
              value={ajusteMonto}
              onChangeText={setAjusteMonto}
              keyboardType="numeric"
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Descripción del ajuste"
              placeholderTextColor={COLORS.gray}
              value={ajusteDesc}
              onChangeText={setAjusteDesc}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.modalCancelTxt}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirmBtn} onPress={confirmarAjuste} disabled={guardando}>
                {guardando
                  ? <ActivityIndicator color={COLORS.white} />
                  : <Text style={styles.modalConfirmTxt}>Aplicar</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: COLORS.background },
  center:       { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scroll:       { padding: 16, paddingBottom: 32 },

  // Admin card
  adminCard:      { backgroundColor: COLORS.primary, borderRadius: 20, padding: 24, alignItems: 'center', marginBottom: 20, elevation: 4 },
  adminCardLabel: { fontSize: 14, fontWeight: '600', color: COLORS.white + 'CC' },
  adminCardMonto: { fontSize: 38, fontWeight: '900', color: COLORS.white, letterSpacing: -1, marginTop: 4 },
  adminCardHint:  { fontSize: 11, color: COLORS.white + '80', marginTop: 6 },

  // Socios
  seccionHeader:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  seccion:        { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase' },
  addBtn:         { backgroundColor: COLORS.primary + '15', borderRadius: 16, paddingVertical: 5, paddingHorizontal: 12 },
  addBtnTxt:      { fontSize: 13, fontWeight: '700', color: COLORS.primary },

  emptySocios:    { backgroundColor: COLORS.white, borderRadius: 12, padding: 16, marginBottom: 8 },
  emptySociosTxt: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },

  socioCard:      { backgroundColor: COLORS.white, borderRadius: 14, padding: 16, marginBottom: 10, elevation: 2, flexDirection: 'row', alignItems: 'center', gap: 12 },
  socioInfo:      { flex: 1 },
  socioNombre:    { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  socioAlias:     { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  socioPctRow:    { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  pctBadge:       { backgroundColor: COLORS.primary + '15', borderRadius: 8, paddingVertical: 2, paddingHorizontal: 8 },
  pctBadgeTxt:    { fontSize: 12, fontWeight: '800', color: COLORS.primary },
  disponibleTxt:  { fontSize: 13, color: COLORS.textSecondary },
  socioBtns:      { flexDirection: 'column', gap: 6, alignItems: 'flex-end' },
  socioRetirarBtn:{ backgroundColor: COLORS.error + '15', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 12 },
  socioRetirarTxt:{ fontSize: 13, fontWeight: '800', color: COLORS.error },
  socioEditBtn:   { padding: 6 },
  socioEditTxt:   { fontSize: 16 },
  socioDelBtn:    { padding: 6 },
  socioDelTxt:    { fontSize: 16 },

  collapsibleHeader:  { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginTop: 8, elevation: 1 },
  collapsibleSub:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 3 },
  collapsibleChevron: { fontSize: 20, fontWeight: '800', color: COLORS.primary, marginLeft: 10 },
  collapsibleBody:    { marginTop: 8 },

  // Saldo rows (comerciante/delivery)
  saldoRow:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 12, padding: 14, marginBottom: 8, elevation: 1 },
  saldoNombre:    { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  saldoRol:       { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  saldoAlias:     { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  saldoRight:     { alignItems: 'flex-end' },
  saldoVal:       { fontSize: 16, fontWeight: '800', color: COLORS.success },
  saldoAjusteHint:{ fontSize: 10, color: COLORS.gray, marginTop: 2 },

  // Filtros movimientos
  filtrosScroll:    { paddingBottom: 10, gap: 8, marginBottom: 4 },
  filtroChip:       { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white },
  filtroChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '15' },
  filtroTxt:        { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  filtroTxtActive:  { color: COLORS.primary },
  sinMovs:          { textAlign: 'center', color: COLORS.textSecondary, marginTop: 16, fontSize: 13 },
  movRow:           { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 10, padding: 12, marginBottom: 6, elevation: 1 },
  movInfo:          { flex: 1 },
  movDesc:          { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  movFecha:         { fontSize: 11, color: COLORS.gray, marginTop: 2 },
  movMonto:         { fontSize: 14, fontWeight: '800' },

  pendingCount:      { backgroundColor: COLORS.warning + '20', borderRadius: 10, paddingVertical: 3, paddingHorizontal: 10 },
  pendingCountTxt:   { fontSize: 12, fontWeight: '800', color: COLORS.warning },
  retiroCard:        { backgroundColor: COLORS.white, borderRadius: 14, padding: 14, marginBottom: 10, elevation: 2 },
  retiroTop:         { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  retiroNombre:      { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  retiroRol:         { fontSize: 12, fontWeight: '500', color: COLORS.textSecondary },
  retiroAlias:       { fontSize: 13, color: COLORS.textSecondary, marginTop: 3 },
  retiroFecha:       { fontSize: 11, color: COLORS.gray, marginTop: 4 },
  retiroMotivo:      { fontSize: 11, color: COLORS.error, marginTop: 3 },
  retiroDetalleHint: { fontSize: 11, color: COLORS.primary, fontWeight: '700', marginTop: 5 },
  retiroMonto:       { fontSize: 17, fontWeight: '900', color: COLORS.primary },
  retiroBadge:       { borderRadius: 8, paddingVertical: 3, paddingHorizontal: 8 },
  retiroBadgeTxt:    { fontSize: 11, fontWeight: '800' },
  retiroBtns:        { flexDirection: 'row', gap: 8, marginTop: 12 },
  retiroPagarBtn:    { flex: 1, backgroundColor: COLORS.success, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  retiroPagarTxt:    { fontSize: 13, fontWeight: '800', color: COLORS.white },
  retiroRechazarBtn: { backgroundColor: COLORS.error + '15', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center' },
  retiroRechazarTxt: { fontSize: 13, fontWeight: '700', color: COLORS.error },

  // Modal
  modalOverlay:    { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalBox:        { backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 },
  modalTitle:      { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 6 },
  modalHint:       { fontSize: 13, color: COLORS.textSecondary, marginBottom: 16 },
  modalInput:      { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.textPrimary, marginBottom: 12 },
  modalInputBig:   { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 22, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 16, textAlign: 'center' },
  modalBtns:       { flexDirection: 'row', gap: 12, marginTop: 4 },
  modalCancelBtn:  { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid },
  modalCancelTxt:  { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  modalConfirmBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderRadius: 12, backgroundColor: COLORS.primary },
  modalConfirmTxt: { fontSize: 15, fontWeight: '800', color: COLORS.white },
  socioInfoModal:  { backgroundColor: COLORS.grayLight, borderRadius: 12, padding: 12, marginBottom: 16, gap: 4 },
  socioInfoLine:   { fontSize: 13, color: COLORS.textSecondary },
});

export default BilleteraAdminScreen;
