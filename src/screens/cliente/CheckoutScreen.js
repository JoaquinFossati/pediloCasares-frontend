import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, TextInput, Switch, Platform,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import * as Location from 'expo-location';
import { useCart } from '../../context/CartContext';
import { pedidosAPI, usuariosAPI, cuponesAPI, comerciosAPI } from '../../api';
import { COLORS, fp, BILLETERAS } from '../../constants';
import { getBottomContentPadding } from '../../utils/layout';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faMoneyBills, faMobileScreen, faMotorcycle, faPersonWalking, faBolt, faCalendarDays, faMapLocationDot, faNoteSticky, faClock, faArrowLeft } from '@fortawesome/free-solid-svg-icons';

const METODOS_PAGO = [
  { id: 'efectivo',      label: 'Efectivo',      icon: faMoneyBills },
  { id: 'transferencia', label: 'Transferencia',  icon: faMobileScreen },
];

const TIPO_ENTREGA_OPTS = [
  { id: 'delivery', label: 'A domicilio',    icon: faMotorcycle },
  { id: 'retiro',   label: 'Retiro en local', icon: faPersonWalking },
];

const CheckoutScreen = ({ navigation }) => {
  const { items, subtotal, clearCart, comercioId, costoEnvio, comisionPorcentaje, tipoEntrega, setTipoEntrega } = useCart();
  const { bottom: bottomInset } = useLayoutInsets();
  const [metodoPago, setMetodoPago]         = useState('efectivo');
  const [billetera, setBilletera]           = useState(null); // sub-tipo cuando metodoPago='transferencia'
  const [sinDelivery, setSinDelivery]       = useState(false);
  const [direccion, setDireccion]   = useState('');
  const [notas, setNotas]           = useState('');
  const [loading, setLoading]       = useState(false);
  const [errors, setErrors]         = useState({});
  const [comisionPct, setComisionPct] = useState(parseFloat(comisionPorcentaje) || 0);
  const [costoEnvioVigente, setCostoEnvioVigente] = useState(parseFloat(costoEnvio) || 0);

  // Cupón
  const [cuponCodigo, setCuponCodigo]   = useState('');
  const [cuponInfo, setCuponInfo]       = useState(null); // { cuponId, descuento, descripcion, tipo, valor }
  const [cuponError, setCuponError]     = useState('');
  const [aplicandoCupon, setAplicandoCupon] = useState(false);

  // Programar encargue
  const [esProgramado, setEsProgramado] = useState(false);
  const [diaIdx, setDiaIdx]             = useState(0);
  const [hora, setHora]                 = useState(() => Math.min(new Date().getHours() + 1, 23));
  const [minuto, setMinuto]             = useState(0);
  const [errProgramado, setErrProgramado] = useState('');

  const diasDisponibles = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      d.setHours(0, 0, 0, 0);
      const label = i === 0 ? 'Hoy' : i === 1 ? 'Mañana'
        : d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' });
      return { label, date: new Date(d) };
    });
  }, []);

  const MINUTOS_OPCIONES = [0, 15, 30, 45];

  const [direcciones, setDirecciones]       = useState([]);
  const [seleccionada, setSeleccionada]     = useState(null);
  const [guardarDir, setGuardarDir]         = useState(false);
  const [nombreDir, setNombreDir]           = useState('Casa');

  const envio      = tipoEntrega === 'retiro' ? 0 : costoEnvioVigente;
  const descuento  = cuponInfo?.descuento || 0;
  const comision   = Math.round((subtotal * comisionPct / 100) * 100) / 100;
  const total      = subtotal + envio + comision - descuento;

  // Traer comisión y envío vigentes del comercio para no depender de un carrito viejo
  useEffect(() => {
    if (!comercioId) return;
    comerciosAPI.obtener(comercioId)
      .then(({ data }) => {
        setComisionPct(parseFloat(data.comisionPorcentajeEfectivo ?? data.comisionPorcentaje) || 0);
        const envioVigente = parseFloat(data.costoEnvioEfectivo ?? data.costoEnvio);
        if (Number.isFinite(envioVigente)) setCostoEnvioVigente(envioVigente);
      })
      .catch(() => {});
  }, [comercioId]);

  useEffect(() => {
    usuariosAPI.listarDirecciones()
      .then(({ data }) => {
        setDirecciones(data);
        const principal = data.find(d => d.principal) || data[0];
        if (principal) {
          setSeleccionada(principal.id);
          setDireccion(principal.direccion);
        }
      })
      .catch(() => {});
  }, []);

  const [coordsSeleccionada, setCoordsSeleccionada] = useState(null);
  const [buscandoUbicacion, setBuscandoUbicacion]   = useState(false);

  const usarUbicacionActual = async () => {
    setSeleccionada(null);
    setBuscandoUbicacion(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permiso denegado', 'Activá los permisos de ubicación en la configuración del celular.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude } = loc.coords;
      // Reverse geocoding con Nominatim (gratuito, sin API key)
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
        { headers: { 'Accept-Language': 'es', 'User-Agent': 'PediloCasares/1.0' } }
      );
      const geo = await res.json();
      const addr = geo.address;
      const calle = addr.road || addr.street || '';
      const numero = addr.house_number || '';
      const ciudad = addr.city || addr.town || addr.village || '';
      const direccionFormateada = [calle, numero, ciudad].filter(Boolean).join(' ').trim()
        || geo.display_name?.split(',').slice(0, 2).join(',').trim()
        || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      setDireccion(direccionFormateada);
      setCoordsSeleccionada({ lat: latitude, lng: longitude });
      setSeleccionada(null);
      if (errors.direccion) setErrors({});
    } catch {
      Alert.alert('Error', 'No se pudo obtener tu ubicación. Intentá de nuevo.');
    } finally {
      setBuscandoUbicacion(false);
    }
  };

  // Verifica disponibilidad de deliveries (se llama al montar y al cambiar tipo)
  const checkDelivery = useCallback(async () => {
    try {
      const { data } = await usuariosAPI.deliveriesDisponibles();
      setSinDelivery(data.count === 0);
    } catch {
      setSinDelivery(false); // Si el endpoint falla, no bloqueamos
    }
  }, []);

  // Chequea al abrir la pantalla si ya hay delivery seleccionado
  useEffect(() => {
    if (tipoEntrega === 'delivery') checkDelivery();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectTipoEntrega = (tipo) => {
    setTipoEntrega(tipo);
    if (tipo === 'delivery') {
      checkDelivery();
    } else {
      setSinDelivery(false);
    }
  };

  const seleccionarDireccion = (dir) => {
    setSeleccionada(dir.id);
    setDireccion(dir.direccion);
    setCoordsSeleccionada(dir.latitud && dir.longitud ? { lat: dir.latitud, lng: dir.longitud } : null);
    if (errors.direccion) setErrors({});
  };

  const limpiarSeleccion = () => {
    setSeleccionada(null);
    setDireccion('');
    setCoordsSeleccionada(null);
  };

  const aplicarCupon = async () => {
    const codigo = cuponCodigo.trim().toUpperCase();
    if (!codigo) return;
    setAplicandoCupon(true);
    setCuponError('');
    setCuponInfo(null);
    try {
      const { data } = await cuponesAPI.validar({ codigo, comercioId, subtotal });
      setCuponInfo(data);
    } catch (err) {
      setCuponError(err.response?.data?.error || 'Cupón inválido o no aplicable');
    } finally {
      setAplicandoCupon(false);
    }
  };

  const quitarCupon = () => {
    setCuponInfo(null);
    setCuponCodigo('');
    setCuponError('');
  };

  const validate = () => {
    const e = {};
    if (tipoEntrega === 'delivery') {
      if (!direccion.trim()) {
        e.direccion = 'Ingresá la dirección de entrega';
      } else if (direccion.trim().length < 8) {
        e.direccion = 'La dirección es demasiado corta';
      }
      if (guardarDir && !seleccionada && !nombreDir.trim()) {
        e.nombreDir = 'Ponele un nombre a la dirección (ej: Casa)';
      }
    }
    if (metodoPago === 'transferencia' && !billetera) {
      e.billetera = 'Elegí una billetera o banco para pagar';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const enviarPedido = async (payload) => {
    const { data } = await pedidosAPI.crear(payload);
    clearCart();
    navigation.replace('PedidoConfirmado', {
      pedidoId:     data.id,
      numeroPedido: data.numeroPedido,
      metodoPago:   payload.metodoPago,
      billetera:    payload.billetera || null,
      pagoEstado:   data.pagoEstado || null,
      total:        parseFloat(data.total) || total,
    });
  };

  const handleConfirmar = async () => {
    if (!items.length) return;
    if (!validate()) return;

    // Validar fecha/hora si es programado
    let programadoPara = undefined;
    if (esProgramado) {
      const dt = new Date(diasDisponibles[diaIdx].date);
      dt.setHours(hora, minuto, 0, 0);
      const minFuturo = new Date(Date.now() + 30 * 60 * 1000);
      if (dt <= minFuturo) {
        setErrProgramado('El horario debe ser al menos 30 minutos en el futuro');
        return;
      }
      programadoPara = dt.toISOString();
    }

    setLoading(true);
    let payload;
    try {
      if (tipoEntrega === 'delivery' && guardarDir && !seleccionada && direccion.trim()) {
        await usuariosAPI.crearDireccion({ nombre: nombreDir || 'Casa', direccion: direccion.trim() });
      }
      payload = {
        comercioId,
        metodoPago,
        notas,
        tipoEntrega,
        direccionEntrega: tipoEntrega === 'retiro' ? 'Retiro en local' : direccion.trim(),
        ...(tipoEntrega === 'delivery' && coordsSeleccionada ? {
          latitudEntrega:  coordsSeleccionada.lat,
          longitudEntrega: coordsSeleccionada.lng,
        } : {}),
        items: items.map(i => ({
          productoId: i.id,
          cantidad: i.cantidad,
          ...(i.variantes     ? { variantes: i.variantes }         : {}),
          ...(i.observaciones ? { observaciones: i.observaciones } : {}),
        })),
        ...(programadoPara ? { programadoPara } : {}),
        ...(cuponInfo ? { cuponCodigo: cuponCodigo.trim().toUpperCase() } : {}),
        ...(billetera ? { billetera } : {}),
      };
      await enviarPedido(payload);
    } catch (err) {
      if (err.response?.status === 409) {
        const { pedidoActivoId, pedidoActivoEstado } = err.response.data;
        const puedeEditar = ['pendiente', 'preparando'].includes(pedidoActivoEstado);
        const botones = [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Hacer nuevo pedido',
            onPress: async () => {
              setLoading(true);
              try {
                await enviarPedido({ ...payload, forzar: true });
              } catch (e2) {
                Alert.alert('Error', e2.response?.data?.error || 'No se pudo crear el pedido');
              } finally {
                setLoading(false);
              }
            },
          },
        ];
        if (puedeEditar && pedidoActivoId) {
          botones.splice(1, 0, {
            text: 'Editar mi pedido actual',
            onPress: () => navigation.navigate('EditarPedido', { pedidoId: pedidoActivoId }),
          });
        }
        Alert.alert(
          'Ya tenés un pedido activo',
          'Tenés un pedido en curso en este comercio. ¿Qué querés hacer?',
          botones
        );
      } else {
        Alert.alert('Error', err.response?.data?.error || err.response?.data?.message || 'No se pudo crear el pedido');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Confirmar pedido</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Tipo de entrega */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>¿Cómo recibís el pedido?</Text>
          <View style={styles.tipoRow}>
            {TIPO_ENTREGA_OPTS.map(opt => (
              <TouchableOpacity
                key={opt.id}
                style={[styles.tipoBtn, tipoEntrega === opt.id && styles.tipoBtnActive]}
                onPress={() => handleSelectTipoEntrega(opt.id)}
              >
                <FontAwesomeIcon icon={opt.icon} size={26} color={tipoEntrega === opt.id ? COLORS.primary : COLORS.gray} style={{ marginBottom: 6 }} />
                <Text style={[styles.tipoLabel, tipoEntrega === opt.id && styles.tipoLabelActive]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {sinDelivery && (
            <View style={styles.sinDeliveryBanner}>
              <Text style={styles.sinDeliveryTxt}>
                ⚠️ No hay repartidores disponibles en este momento. Podés igualmente hacer el pedido, pero puede demorar en ser tomado.
              </Text>
            </View>
          )}
        </View>

        {/* Cuándo */}
        <View style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <FontAwesomeIcon icon={faClock} size={15} color={COLORS.textPrimary} />
            <Text style={styles.sectionTitle}> ¿Cuándo?</Text>
          </View>
          <View style={styles.tipoRow}>
            <TouchableOpacity
              style={[styles.tipoBtn, !esProgramado && styles.tipoBtnActive]}
              onPress={() => { setEsProgramado(false); setErrProgramado(''); }}
            >
              <FontAwesomeIcon icon={faBolt} size={26} color={!esProgramado ? COLORS.primary : COLORS.gray} style={{ marginBottom: 6 }} />
              <Text style={[styles.tipoLabel, !esProgramado && styles.tipoLabelActive]}>Ahora</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tipoBtn, esProgramado && styles.tipoBtnActive]}
              onPress={() => setEsProgramado(true)}
            >
              <FontAwesomeIcon icon={faCalendarDays} size={26} color={esProgramado ? COLORS.primary : COLORS.gray} style={{ marginBottom: 6 }} />
              <Text style={[styles.tipoLabel, esProgramado && styles.tipoLabelActive]}>Programar</Text>
            </TouchableOpacity>
          </View>

          {esProgramado && (
            <>
              <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chipsScroll, { marginBottom: 14 }]}>
                {diasDisponibles.map((dia, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.chip, diaIdx === idx && styles.chipActivo]}
                    onPress={() => setDiaIdx(idx)}
                  >
                    <Text style={[styles.chipLabel, diaIdx === idx && styles.chipLabelActivo]}>{dia.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={styles.timePicker}>
                <View style={styles.timeUnit}>
                  <TouchableOpacity style={styles.timeArrow} onPress={() => setHora(h => (h - 1 + 24) % 24)}>
                    <Text style={styles.timeArrowTxt}>‹</Text>
                  </TouchableOpacity>
                  <Text style={styles.timeValue}>{String(hora).padStart(2, '0')}</Text>
                  <TouchableOpacity style={styles.timeArrow} onPress={() => setHora(h => (h + 1) % 24)}>
                    <Text style={styles.timeArrowTxt}>›</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.timeSep}>:</Text>
                <View style={styles.timeUnit}>
                  <TouchableOpacity style={styles.timeArrow} onPress={() => setMinuto(m => { const i = MINUTOS_OPCIONES.indexOf(m); return MINUTOS_OPCIONES[(i - 1 + 4) % 4]; })}>
                    <Text style={styles.timeArrowTxt}>‹</Text>
                  </TouchableOpacity>
                  <Text style={styles.timeValue}>{String(minuto).padStart(2, '0')}</Text>
                  <TouchableOpacity style={styles.timeArrow} onPress={() => setMinuto(m => { const i = MINUTOS_OPCIONES.indexOf(m); return MINUTOS_OPCIONES[(i + 1) % 4]; })}>
                    <Text style={styles.timeArrowTxt}>›</Text>
                  </TouchableOpacity>
                </View>
              </View>
              {errProgramado ? <Text style={styles.errorText}>{errProgramado}</Text> : null}
            </>
          )}
        </View>

        {/* Resumen */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Resumen</Text>
          {items.map(item => (
            <View key={item.id}>
              <View style={styles.itemRow}>
                <Text style={styles.itemCant}>{item.cantidad % 1 !== 0 ? `${Math.floor(item.cantidad)}½x` : `${item.cantidad}x`}</Text>
                <Text style={styles.itemNombre}>{item.nombre}</Text>
                <Text style={styles.itemPrecio}>${fp(item.precio * item.cantidad)}</Text>
              </View>
              {(item.variantes?.length || 0) > 0 && (
                <View style={styles.variantesDetalle}>
                  {item.variantes.map(v => (
                    <Text key={v.varianteId} style={styles.varianteDetalleText}>
                      · {v.nombre} ×{v.cantidad}
                    </Text>
                  ))}
                </View>
              )}
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.itemRow}>
            <Text style={[styles.itemNombre, { color: COLORS.textSecondary }]}>Subtotal</Text>
            <Text style={styles.itemPrecio}>${fp(subtotal)}</Text>
          </View>
          <View style={styles.itemRow}>
            <Text style={[styles.itemNombre, { color: COLORS.textSecondary }]}>Envío</Text>
            <Text style={[styles.itemPrecio, tipoEntrega === 'retiro' && { color: COLORS.success, fontWeight: '700' }]}>
              {tipoEntrega === 'retiro' ? 'Gratis' : `$${fp(costoEnvioVigente)}`}
            </Text>
          </View>
          {comision > 0 && (
            <View style={styles.itemRow}>
              <Text style={[styles.itemNombre, { color: COLORS.textSecondary }]}>
                Servicio Pintó ({comisionPct}%)
              </Text>
              <Text style={styles.itemPrecio}>${fp(comision)}</Text>
            </View>
          )}
          {cuponInfo && (
            <View style={styles.itemRow}>
              <Text style={[styles.itemNombre, { color: COLORS.success }]}>
                🎟️ {cuponInfo.descripcion || cuponInfo.codigo || 'Cupón aplicado'}
              </Text>
              <Text style={[styles.itemPrecio, { color: COLORS.success }]}>
                −${fp(cuponInfo.descuento)}
              </Text>
            </View>
          )}
          <View style={[styles.itemRow, { marginTop: 8 }]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalVal}>${fp(total)}</Text>
          </View>
        </View>

        {/* Dirección — solo si es delivery */}
        {tipoEntrega === 'delivery' && (
        <View style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <FontAwesomeIcon icon={faMapLocationDot} size={15} color={COLORS.primary} />
            <Text style={styles.sectionTitle}> Dirección de entrega</Text>
          </View>

          {direcciones.length > 0 && (
            <ScrollView keyboardShouldPersistTaps="handled" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
              {direcciones.map(d => (
                <TouchableOpacity
                  key={d.id}
                  style={[styles.chip, seleccionada === d.id && styles.chipActivo]}
                  onPress={() => seleccionarDireccion(d)}
                >
                  <Text style={[styles.chipLabel, seleccionada === d.id && styles.chipLabelActivo]}>
                    {d.nombre}
                  </Text>
                  {d.principal && <Text style={styles.chipPrincipal}> ★</Text>}
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[styles.chip, !seleccionada && styles.chipActivo]}
                onPress={limpiarSeleccion}
              >
                <Text style={[styles.chipLabel, !seleccionada && styles.chipLabelActivo]}>+ Nueva</Text>
              </TouchableOpacity>
            </ScrollView>
          )}

          <TextInput
            style={[styles.addressInput, errors.direccion && styles.addressInputError]}
            placeholder="Ej: San Martín 450, Carlos Casares"
            placeholderTextColor={COLORS.gray}
            value={direccion}
            onChangeText={v => {
              setDireccion(v);
              setSeleccionada(null);
              setCoordsSeleccionada(null);
              if (errors.direccion) setErrors({});
            }}
            multiline
            editable={!seleccionada}
          />
          <TouchableOpacity
            style={styles.ubicacionBtn}
            onPress={usarUbicacionActual}
            disabled={buscandoUbicacion}
          >
            {buscandoUbicacion
              ? <ActivityIndicator size="small" color={COLORS.primary} />
              : <><FontAwesomeIcon icon={faMapLocationDot} size={14} color={COLORS.primary} /><Text style={[styles.ubicacionBtnTxt, { marginLeft: 6 }]}>Usar mi ubicación actual</Text></>
            }
          </TouchableOpacity>
          {coordsSeleccionada && !seleccionada && (
            <Text style={styles.coordsConfirm}>✅ Ubicación GPS guardada</Text>
          )}
          {errors.direccion && <Text style={styles.errorText}>{errors.direccion}</Text>}

          {/* Guardar nueva dirección */}
          {!seleccionada && direccion.trim().length > 5 && (
            <View style={{ marginTop: 12 }}>
              <View style={styles.guardarDirRow}>
                <Switch
                  value={guardarDir}
                  onValueChange={v => { setGuardarDir(v); if (errors.nombreDir) setErrors(e => ({ ...e, nombreDir: undefined })); }}
                  trackColor={{ false: COLORS.grayMid, true: COLORS.primary + '80' }}
                  thumbColor={guardarDir ? COLORS.primary : COLORS.gray}
                />
                <Text style={styles.guardarDirLabel}>Guardar esta dirección</Text>
                {guardarDir && (
                  <TextInput
                    style={[styles.nombreDirInput, errors.nombreDir && { borderColor: COLORS.error }]}
                    value={nombreDir}
                    onChangeText={v => { setNombreDir(v); if (errors.nombreDir) setErrors(e => ({ ...e, nombreDir: undefined })); }}
                    placeholder="Ej: Casa, Trabajo..."
                    placeholderTextColor={COLORS.gray}
                  />
                )}
              </View>
              {errors.nombreDir && <Text style={styles.errorText}>{errors.nombreDir}</Text>}
            </View>
          )}
        </View>
        )}

        {/* Notas */}
        <View style={styles.section}>
          <View style={styles.sectionTitleRow}>
            <FontAwesomeIcon icon={faNoteSticky} size={15} color={COLORS.textPrimary} />
            <Text style={styles.sectionTitle}> Notas (opcional)</Text>
          </View>
          <TextInput
            style={styles.addressInput}
            placeholder="Ej: departamento 3B, timbre roto, portón verde..."
            placeholderTextColor={COLORS.gray}
            value={notas}
            onChangeText={setNotas}
            multiline
          />
        </View>

        {/* Cupón de descuento */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>¿Tenés un cupón?</Text>
          {cuponInfo ? (
            <View style={styles.cuponAplicado}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cuponAplicadoTxt}>
                  🎟️ {cuponInfo.tipo === 'porcentaje' ? `${cuponInfo.valor}% de descuento` : `$${fp(cuponInfo.valor)} de descuento`}
                </Text>
                {cuponInfo.descripcion ? (
                  <Text style={styles.cuponAplicadoSub}>{cuponInfo.descripcion}</Text>
                ) : null}
                <Text style={styles.cuponAplicadoAhorro}>Ahorrás ${fp(cuponInfo.descuento)}</Text>
              </View>
              <TouchableOpacity onPress={quitarCupon} style={styles.cuponQuitarBtn}>
                <Text style={styles.cuponQuitarTxt}>✕</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={styles.cuponRow}>
                <TextInput
                  style={styles.cuponInput}
                  placeholder="Código de cupón"
                  placeholderTextColor={COLORS.gray}
                  value={cuponCodigo}
                  onChangeText={v => { setCuponCodigo(v.toUpperCase()); setCuponError(''); }}
                  autoCapitalize="characters"
                  returnKeyType="done"
                  onSubmitEditing={aplicarCupon}
                />
                <TouchableOpacity
                  style={[styles.cuponBtn, (!cuponCodigo.trim() || aplicandoCupon) && styles.cuponBtnDisabled]}
                  onPress={aplicarCupon}
                  disabled={!cuponCodigo.trim() || aplicandoCupon}
                >
                  {aplicandoCupon
                    ? <ActivityIndicator size="small" color={COLORS.white} />
                    : <Text style={styles.cuponBtnTxt}>Aplicar</Text>
                  }
                </TouchableOpacity>
              </View>
              {cuponError ? <Text style={styles.errorText}>{cuponError}</Text> : null}
            </>
          )}
        </View>

        {/* Método de pago */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Método de pago</Text>

          {/* Nivel 1 — Efectivo vs Online */}
          <View style={styles.tipoRow}>
            <TouchableOpacity
              style={[styles.tipoBtn, metodoPago === 'efectivo' && styles.tipoBtnActive]}
              onPress={() => { setMetodoPago('efectivo'); setBilletera(null); if (errors.billetera) setErrors(e => ({ ...e, billetera: undefined })); }}
            >
              <FontAwesomeIcon icon={faMoneyBills} size={26} color={metodoPago === 'efectivo' ? COLORS.primary : COLORS.gray} style={{ marginBottom: 6 }} />
              <Text style={[styles.tipoLabel, metodoPago === 'efectivo' && styles.tipoLabelActive]}>Efectivo</Text>
              <Text style={[styles.tipoSublabel, metodoPago === 'efectivo' && { color: COLORS.primary + '99' }]}>Al recibir</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tipoBtn, metodoPago === 'transferencia' && styles.tipoBtnActive]}
              onPress={() => setMetodoPago('transferencia')}
            >
              <FontAwesomeIcon icon={faMobileScreen} size={26} color={metodoPago === 'transferencia' ? COLORS.primary : COLORS.gray} style={{ marginBottom: 6 }} />
              <Text style={[styles.tipoLabel, metodoPago === 'transferencia' && styles.tipoLabelActive]}>Transferencia</Text>
              <Text style={[styles.tipoSublabel, metodoPago === 'transferencia' && { color: COLORS.primary + '99' }]}>Alias / CBU</Text>
            </TouchableOpacity>
          </View>

          {/* Nivel 2 — Selector de billetera */}
          {metodoPago === 'transferencia' && (
            <>
              <Text style={styles.billeteraLabel}>Elegí desde dónde transferís:</Text>
              <View style={styles.billeterasGrid}>
                {BILLETERAS.map(b => (
                  <TouchableOpacity
                    key={b.id}
                    style={[
                      styles.billeteraBtn,
                      billetera === b.id && { borderColor: b.color, backgroundColor: b.color + '12' },
                    ]}
                    onPress={() => { setBilletera(b.id); if (errors.billetera) setErrors(e => ({ ...e, billetera: undefined })); }}
                  >
                    <Text style={styles.billeteraEmoji}>{b.emoji}</Text>
                    <Text style={[styles.billeteraName, billetera === b.id && { color: b.color, fontWeight: '700' }]}>
                      {b.label}
                    </Text>
                    <Text style={styles.billeteraDesc}>{b.desc}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {errors.billetera ? <Text style={styles.errorText}>{errors.billetera}</Text> : null}
              <Text style={styles.transferHint}>
                Vas a transferir manualmente a nuestro alias/CBU. El pedido se prepara cuando confirmemos la transferencia.
              </Text>
            </>
          )}
        </View>
      </ScrollView>

      <View style={[styles.footer, { padding: 16, paddingBottom: getBottomContentPadding(bottomInset, 16) }]}>
        <TouchableOpacity
          style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]}
          onPress={handleConfirmar}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color={COLORS.white} />
            : <Text style={styles.confirmBtnText}>
                {esProgramado
                  ? `Pedir para el ${diasDisponibles[diaIdx]?.label} ${String(hora).padStart(2,'0')}:${String(minuto).padStart(2,'0')} · $${fp(total)}`
                  : `Hacer pedido · $${fp(total)}`}
              </Text>
          }
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  header:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:        { padding: 4, marginRight: 12 },
  backIcon:       { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:    { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  scroll:         { padding: 16, paddingBottom: 100 },
  section:        { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, marginBottom: 16, elevation: 2 },
  sectionTitleRow:{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  sectionTitle:   { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  itemRow:        { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  itemCant:       { fontSize: 14, fontWeight: '700', color: COLORS.primary, width: 28 },
  itemNombre:     { flex: 1, fontSize: 14, color: COLORS.textPrimary },
  itemPrecio:     { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  variantesDetalle:     { paddingLeft: 28, marginTop: -4, marginBottom: 6 },
  varianteDetalleText:  { fontSize: 12, color: COLORS.textSecondary },
  divider:        { height: 1, backgroundColor: COLORS.grayLight, marginVertical: 10 },
  totalLabel:     { flex: 1, fontSize: 16, fontWeight: '800', color: COLORS.textPrimary },
  totalVal:       { fontSize: 16, fontWeight: '800', color: COLORS.primary },
  // Chips de direcciones
  chipsScroll:    { paddingBottom: 12, gap: 8 },
  chip:           { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center' },
  chipActivo:     { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '12' },
  chipLabel:      { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  chipLabelActivo:{ color: COLORS.primary },
  chipPrincipal:  { fontSize: 12, color: COLORS.primary },
  // Input dirección
  addressInput:      { borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 12, padding: 12, fontSize: 14, color: COLORS.textPrimary, minHeight: 52 },
  addressInputError: { borderColor: COLORS.error },
  errorText:         { fontSize: 12, color: COLORS.error, marginTop: 4 },
  ubicacionBtn:      { marginTop: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 10, borderWidth: 1.5, borderColor: COLORS.primary, backgroundColor: COLORS.primary + '10' },
  ubicacionBtnTxt:   { fontSize: 14, fontWeight: '700', color: COLORS.primary },
  coordsConfirm:     { fontSize: 12, color: COLORS.success, fontWeight: '600', marginTop: 6 },
  // Guardar dirección
  guardarDirRow:   { flexDirection: 'row', alignItems: 'center', marginTop: 12, gap: 8, flexWrap: 'wrap' },
  guardarDirLabel: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '500' },
  nombreDirInput:  { flex: 1, minWidth: 120, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, fontSize: 13, color: COLORS.textPrimary },
  // Billeteras
  tipoSublabel:     { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  billeteraLabel:   { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, marginTop: 14, marginBottom: 10 },
  billeterasGrid:   { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  billeteraBtn:     { width: '31%', borderWidth: 1.5, borderColor: COLORS.grayMid, borderRadius: 12, padding: 10, alignItems: 'center' },
  billeteraEmoji:   { fontSize: 22, marginBottom: 4 },
  billeteraName:    { fontSize: 11, fontWeight: '600', color: COLORS.textPrimary, textAlign: 'center' },
  billeteraDesc:    { fontSize: 10, color: COLORS.textSecondary, textAlign: 'center', marginTop: 2 },
  transferHint:     { fontSize: 12, color: COLORS.textSecondary, marginTop: 10, lineHeight: 17 },
  footer:         { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: COLORS.white, elevation: 8 },
  confirmBtn:     { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  confirmBtnDisabled: { opacity: 0.6 },
  confirmBtnText: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  // Time picker
  timePicker:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  timeUnit:    { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, borderRadius: 12, overflow: 'hidden' },
  timeArrow:   { paddingHorizontal: 18, paddingVertical: 14 },
  timeArrowTxt:{ fontSize: 28, color: COLORS.primary, fontWeight: '300' },
  timeValue:   { fontSize: 32, fontWeight: '900', color: COLORS.textPrimary, minWidth: 56, textAlign: 'center' },
  timeSep:     { fontSize: 32, fontWeight: '900', color: COLORS.textPrimary },
  // Cupón
  cuponRow:           { flexDirection: 'row', gap: 10, marginTop: 10 },
  cuponInput:         { flex: 1, borderWidth: 1.5, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: COLORS.textPrimary, letterSpacing: 1 },
  cuponBtn:           { backgroundColor: COLORS.primary, paddingHorizontal: 18, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  cuponBtnDisabled:   { opacity: 0.5 },
  cuponBtnTxt:        { color: COLORS.white, fontWeight: '700', fontSize: 14 },
  cuponAplicado:      { flexDirection: 'row', alignItems: 'center', marginTop: 10, backgroundColor: COLORS.success + '12', borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: COLORS.success + '40' },
  cuponAplicadoTxt:   { fontSize: 14, fontWeight: '700', color: COLORS.success },
  cuponAplicadoSub:   { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  cuponAplicadoAhorro:{ fontSize: 13, fontWeight: '600', color: COLORS.success, marginTop: 4 },
  cuponQuitarBtn:     { padding: 6 },
  cuponQuitarTxt:     { fontSize: 16, color: COLORS.textSecondary, fontWeight: '700' },
  // Sin delivery
  sinDeliveryBanner: { marginTop: 12, backgroundColor: '#FFF8E1', borderRadius: 10, padding: 12, borderLeftWidth: 3, borderLeftColor: '#F59E0B' },
  sinDeliveryTxt:    { fontSize: 13, color: '#92400E', fontWeight: '500', lineHeight: 18 },
  // Tipo entrega
  tipoRow:        { flexDirection: 'row', gap: 12 },
  tipoBtn:        { flex: 1, borderWidth: 2, borderColor: COLORS.grayLight, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  tipoBtnActive:  { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '10' },
  tipoLabel:      { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  tipoLabelActive:{ color: COLORS.primary },
});

export default CheckoutScreen;
