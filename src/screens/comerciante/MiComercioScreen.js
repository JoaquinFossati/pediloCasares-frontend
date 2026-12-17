import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  Alert, ActivityIndicator, KeyboardAvoidingView, Platform, Image, Switch,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { useSafeAreaInsets as useLayoutInsets } from '../../components/common/SafeAreaView';
import * as ImagePicker from 'expo-image-picker';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faShop, faStar, faSackDollar, faCamera, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { dashboardAPI, comerciosAPI } from '../../api';
import { COLORS, fp } from '../../constants';

const TIPOS = ['Comida', 'Bebidas', 'Farmacia', 'Supermercado', 'Otros'];

const DIAS = [
  { key: 'lunes',     label: 'Lunes' },
  { key: 'martes',    label: 'Martes' },
  { key: 'miercoles', label: 'Miércoles' },
  { key: 'jueves',    label: 'Jueves' },
  { key: 'viernes',   label: 'Viernes' },
  { key: 'sabado',    label: 'Sábado' },
  { key: 'domingo',   label: 'Domingo' },
];

const HORARIO_DEFAULT = DIAS.reduce((acc, { key }) => {
  acc[key] = { abierto: true, apertura: '09:00', cierre: '22:00' };
  return acc;
}, {});

// ── Temas de color para el card ─────────────────────────────────────────────
const TEMAS = [
  // Claros
  { id: 'clasico',    nombre: 'Clásico',    colorFondo: '#FFFFFF', colorTexto: '#212121', colorAccento: '#2D6CDF' },
  { id: 'cielo',      nombre: 'Cielo',      colorFondo: '#EFF6FF', colorTexto: '#1E3A5F', colorAccento: '#2D6CDF' },
  { id: 'fresco',     nombre: 'Fresco',     colorFondo: '#F0FDF4', colorTexto: '#14532D', colorAccento: '#16A34A' },
  { id: 'menta',      nombre: 'Menta',      colorFondo: '#F0FDFA', colorTexto: '#134E4A', colorAccento: '#14B8A6' },
  { id: 'aurora',     nombre: 'Aurora',     colorFondo: '#FAF5FF', colorTexto: '#4A1D96', colorAccento: '#8B5CF6' },
  { id: 'salmon',     nombre: 'Salmón',     colorFondo: '#FFF1F2', colorTexto: '#881337', colorAccento: '#F43F5E' },
  { id: 'miel',       nombre: 'Miel',       colorFondo: '#FFFBEB', colorTexto: '#713F12', colorAccento: '#D97706' },
  { id: 'pastel',     nombre: 'Pastel',     colorFondo: '#FDF4FF', colorTexto: '#701A75', colorAccento: '#E879F9' },
  { id: 'hielo',      nombre: 'Hielo',      colorFondo: '#F0F9FF', colorTexto: '#0C4A6E', colorAccento: '#0284C7' },
  // Oscuros
  { id: 'noche',      nombre: 'Noche',      colorFondo: '#1A1F36', colorTexto: '#FFFFFF', colorAccento: '#7C83FD' },
  { id: 'moderno',    nombre: 'Moderno',    colorFondo: '#0F172A', colorTexto: '#F8FAFC', colorAccento: '#06B6D4' },
  { id: 'naturaleza', nombre: 'Naturaleza', colorFondo: '#1B4332', colorTexto: '#FFFFFF', colorAccento: '#52B788' },
  { id: 'fuego',      nombre: 'Fuego',      colorFondo: '#7F1D1D', colorTexto: '#FFFFFF', colorAccento: '#FB923C' },
  { id: 'dorado',     nombre: 'Dorado',     colorFondo: '#78350F', colorTexto: '#FFFFFF', colorAccento: '#FCD34D' },
  { id: 'cafe',       nombre: 'Café',       colorFondo: '#292524', colorTexto: '#FAFAF9', colorAccento: '#D97706' },
  { id: 'brasa',      nombre: 'Brasa',      colorFondo: '#1A0800', colorTexto: '#FFF8F0', colorAccento: '#F97316' },
  { id: 'japon',      nombre: 'Japón',      colorFondo: '#0C0A09', colorTexto: '#FAFAF9', colorAccento: '#EF4444' },
  { id: 'vino',       nombre: 'Vino',       colorFondo: '#4A0522', colorTexto: '#FFF1F2', colorAccento: '#F43F5E' },
  { id: 'cerveza',    nombre: 'Cerveza',    colorFondo: '#431407', colorTexto: '#FFF7ED', colorAccento: '#EA580C' },
  { id: 'acero',      nombre: 'Acero',      colorFondo: '#1C1917', colorTexto: '#F5F5F4', colorAccento: '#F59E0B' },
].map(t => ({ ...t, colorFondo: t.colorFondo.toUpperCase(), colorTexto: t.colorTexto.toUpperCase(), colorAccento: t.colorAccento.toUpperCase() }));

// ── Preview del card ─────────────────────────────────────────────────────────
const CardPreview = ({ form }) => {
  const bg      = form.colorFondo   || '#FFFFFF';
  const txt     = form.colorTexto   || '#212121';
  const accento = form.colorAccento || COLORS.primary;
  const nombre  = form.nombre      || 'Nombre del comercio';
  const desc    = form.descripcion || 'Descripción del comercio';

  const Portada = ({ style, iconSize }) => form.foto
    ? <Image source={{ uri: form.foto }} style={style} resizeMode="cover" />
    : <View style={[style, { justifyContent: 'center', alignItems: 'center', backgroundColor: accento + '22' }]}>
        <FontAwesomeIcon icon={faShop} size={iconSize} color={accento} />
      </View>;

  const Logo = ({ size, borderWidth }) => (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth, borderColor: bg, overflow: 'hidden', backgroundColor: accento + '22' }}>
      {form.logo
        ? <Image source={{ uri: form.logo }} style={{ width: '100%', height: '100%' }} />
        : <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <FontAwesomeIcon icon={faShop} size={Math.round(size * 0.45)} color={accento} />
          </View>
      }
    </View>
  );

  return (
    <View>
      {/* ── Lista (card completo) ── */}
      <Text style={pv.modeLabel}>Lista</Text>
      <View style={[pv.card, { backgroundColor: bg, borderColor: accento + '44' }]}>
        <View style={{ borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' }}>
          <Portada style={pv.listImage} iconSize={36} />
          <View style={[pv.estadoBadge, { backgroundColor: COLORS.success }]}>
            <Text style={pv.estadoTxt}>ABIERTO</Text>
          </View>
        </View>
        <View style={[pv.body, { flexDirection: 'row', alignItems: 'flex-start', padding: 10 }]}>
          <View style={{ marginTop: -46 }}>
            <Logo size={76} borderWidth={3} />
          </View>
          <View style={{ flex: 1, paddingLeft: 10, paddingTop: 4 }}>
            <View style={pv.nameRow}>
              <Text style={[pv.name, { color: txt }]} numberOfLines={1}>{nombre}</Text>
              {form.tipo ? <Text style={[pv.tipo, { color: accento }]}>{form.tipo}</Text> : null}
            </View>
            <Text style={[pv.desc, { color: txt + 'AA' }]} numberOfLines={1}>{desc}</Text>
            <View style={pv.meta}>
              <FontAwesomeIcon icon={faStar} size={11} color={txt + '99'} style={{ marginRight: 2 }} />
              <Text style={[pv.metaItem, { color: txt + '99' }]}>4.8</Text>
              <Text style={[pv.metaDot,  { color: txt + '55' }]}>·</Text>
              <FontAwesomeIcon icon={faSackDollar} size={11} color={txt + '99'} style={{ marginRight: 2 }} />
              <Text style={[pv.metaItem, { color: txt + '99' }]}>Envío $300</Text>
            </View>
          </View>
        </View>
      </View>

      {/* ── Grilla (card cuadrado ~120x120) ── */}
      <Text style={[pv.modeLabel, { marginTop: 14 }]}>Grilla</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[0, 1].map(i => (
          <View key={i} style={[pv.gridCard, { backgroundColor: bg, borderColor: accento + '44', flex: 1 }]}>
            <View style={{ borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' }}>
              <Portada style={pv.gridImage} iconSize={28} />
              <View style={[pv.gridDot, { backgroundColor: COLORS.success }]} />
            </View>
            <View style={[pv.gridBody, { flexDirection: 'row', alignItems: 'flex-start', padding: 8 }]}>
              <View style={{ marginTop: -34 }}>
                <Logo size={56} borderWidth={2.5} />
              </View>
              <View style={{ flex: 1, paddingLeft: 7, paddingTop: 4 }}>
                <Text style={[pv.gridName, { color: txt }]} numberOfLines={2}>{nombre}</Text>
                {form.tipo ? <Text style={[pv.gridTipo, { color: accento }]}>{form.tipo}</Text> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <FontAwesomeIcon icon={faStar} size={11} color={txt + '99'} style={{ marginRight: 2 }} />
                  <Text style={[pv.gridRating, { color: txt + '99' }]}>4.8</Text>
                </View>
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
};

// ── Campo con label ──────────────────────────────────────────────────────────
const CAMPO = ({ label, required, children }) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}{required && ' *'}</Text>
    {children}
  </View>
);

// ── Pantalla principal ───────────────────────────────────────────────────────
const MiComercioScreen = ({ navigation }) => {
  const { bottom: bottomInset } = useLayoutInsets();
  const [comercio, setComercio]   = useState(null);
  const [loading, setLoading]     = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo]       = useState(false);
  const [subiendoLogo, setSubiendoLogo] = useState(false);
  const [form, setForm]           = useState({});
  const [errors, setErrors]       = useState({});

  useEffect(() => {
    const cargar = async () => {
      try {
        const { data } = await dashboardAPI.comercio();
        const c = data.comercio;
        setComercio(c);
        // Normaliza hora "HH:mm:ss" → "HH:mm"
        const normHora = (h) => h ? h.slice(0, 5) : '';
        // Normaliza hex a mayúsculas para comparación consistente con TEMAS
        const normColor = (c, fallback) => (c || fallback).toUpperCase();

        setForm({
          nombre:          c.nombre || '',
          descripcion:     c.descripcion || '',
          direccion:       c.direccion || '',
          telefono:        c.telefono || '',
          horarioApertura: normHora(c.horarioApertura),
          horarioCierre:   normHora(c.horarioCierre),
          horariosSemana:  c.horariosSemana || HORARIO_DEFAULT,
          tipo:            c.tipo || 'Otros',
          foto:            c.foto || null,
          logo:            c.logo || null,
          colorFondo:      normColor(c.colorFondo,   '#FFFFFF'),
          colorTexto:      normColor(c.colorTexto,   '#212121'),
          colorAccento:    normColor(c.colorAccento, COLORS.primary),
          redesSociales:   c.redesSociales || {},
        });
      } catch {
        Alert.alert('Error', 'No se pudo cargar la información del comercio');
      } finally {
        setLoading(false);
      }
    };
    cargar();
  }, []);

  const set = (key, val) => {
    setForm(f => ({ ...f, [key]: val }));
    if (errors[key]) setErrors(e => ({ ...e, [key]: undefined }));
  };

  const setHorarioDia = (dia, campo, valor) => {
    setForm(f => ({
      ...f,
      horariosSemana: {
        ...f.horariosSemana,
        [dia]: { ...f.horariosSemana[dia], [campo]: valor },
      },
    }));
  };

  const setRedes = (key, value) => {
    setForm(f => ({ ...f, redesSociales: { ...(f.redesSociales || {}), [key]: value } }));
  };

  const aplicarTema = (tema) => {
    setForm(f => ({ ...f, colorFondo: tema.colorFondo, colorTexto: tema.colorTexto, colorAccento: tema.colorAccento }));
  };

  const temaActivo = (tema) =>
    (form.colorFondo   || '').toUpperCase() === tema.colorFondo   &&
    (form.colorTexto   || '').toUpperCase() === tema.colorTexto   &&
    (form.colorAccento || '').toUpperCase() === tema.colorAccento;

  const validar = () => {
    const e = {};
    if (!form.nombre?.trim())    e.nombre    = 'El nombre es requerido';
    if (!form.direccion?.trim()) e.direccion = 'La dirección es requerida';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const subirLogo = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería para subir el logo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled) return;

    const asset = result.assets[0];
    setSubiendoLogo(true);
    try {
      const formData = new FormData();
      formData.append('foto', { uri: asset.uri, type: asset.mimeType || 'image/jpeg', name: 'comercio-logo.jpg' });
      const { data: uploadData } = await comerciosAPI.subirFoto(formData);
      await comerciosAPI.actualizar(comercio.id, { logo: uploadData.url });
      setForm(f => ({ ...f, logo: uploadData.url }));
    } catch {
      Alert.alert('Error', 'No se pudo subir el logo. Intentá de nuevo.');
    } finally {
      setSubiendoLogo(false);
    }
  };

  const subirFoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería para subir la foto.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.75,
    });
    if (result.canceled) return;

    const asset = result.assets[0];
    setSubiendo(true);
    try {
      const formData = new FormData();
      formData.append('foto', { uri: asset.uri, type: asset.mimeType || 'image/jpeg', name: 'comercio-portada.jpg' });
      const { data: uploadData } = await comerciosAPI.subirFoto(formData);
      await comerciosAPI.actualizar(comercio.id, { foto: uploadData.url });
      setForm(f => ({ ...f, foto: uploadData.url }));
    } catch {
      Alert.alert('Error', 'No se pudo subir la foto. Intentá de nuevo.');
    } finally {
      setSubiendo(false);
    }
  };

  const guardar = async () => {
    if (!validar()) return;
    setGuardando(true);
    try {
      await comerciosAPI.actualizar(comercio.id, form);
      Alert.alert('¡Guardado!', 'Los datos de tu comercio fueron actualizados.');
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo guardar');
    } finally {
      setGuardando(false);
    }
  };

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  if (!comercio) return (
    <SafeAreaView style={styles.container}>
      <View style={styles.center}>
        <Text style={styles.errorTxt}>No tenés un comercio asignado todavía.</Text>
      </View>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mi comercio</Text>
        <TouchableOpacity onPress={guardar} disabled={guardando}>
          <Text style={[styles.saveBtn, guardando && { opacity: 0.5 }]}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </Text>
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: 48 + bottomInset }]} keyboardShouldPersistTaps="handled">

          {/* ── Preview en tiempo real ── */}
          <View style={styles.previewSection}>
            <Text style={styles.previewLabel}>Vista previa del card</Text>
            <CardPreview form={form} />
          </View>

          {/* ── Foto de portada ── */}
          <Text style={styles.fotoLabel}>Foto de portada</Text>
          <TouchableOpacity style={styles.fotoPortada} onPress={subirFoto} disabled={subiendo} activeOpacity={0.8}>
            {form.foto
              ? <Image source={{ uri: form.foto }} style={styles.fotoPortadaImg} />
              : <View style={styles.fotoPortadaPlaceholder}>
                  <FontAwesomeIcon icon={faShop} size={40} color={COLORS.textSecondary} style={{ marginBottom: 8 }} />
                  <Text style={styles.fotoPortadaTexto}>Foto de portada</Text>
                  <Text style={styles.fotoPortadaHint}>Relación 16:9 recomendada</Text>
                </View>
            }
            <View style={styles.fotoPortadaOverlay}>
              {subiendo
                ? <ActivityIndicator color={COLORS.white} />
                : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <FontAwesomeIcon icon={faCamera} size={14} color={COLORS.white} />
                    <Text style={styles.fotoPortadaOverlayTxt}>{form.foto ? 'Cambiar foto' : 'Agregar foto'}</Text>
                  </View>
              }
            </View>
          </TouchableOpacity>

          {/* ── Logo ── */}
          <Text style={styles.fotoLabel}>Logo</Text>
          <View style={styles.logoRow}>
            <TouchableOpacity style={styles.logoCircle} onPress={subirLogo} disabled={subiendoLogo} activeOpacity={0.8}>
              {form.logo
                ? <Image source={{ uri: form.logo }} style={styles.logoCircleImg} />
                : <View style={styles.logoCirclePlaceholder}>
                    <FontAwesomeIcon icon={faShop} size={36} color={COLORS.textSecondary} />
                  </View>
              }
              {subiendoLogo && (
                <View style={styles.logoCircleOverlay}>
                  <ActivityIndicator color={COLORS.white} size="small" />
                </View>
              )}
            </TouchableOpacity>
            <View style={styles.logoInfo}>
              <Text style={styles.logoInfoTxt}>Imagen cuadrada (1:1)</Text>
              <Text style={styles.logoInfoHint}>Aparece sobre la portada en las tarjetas</Text>
              <TouchableOpacity onPress={subirLogo} disabled={subiendoLogo}>
                <Text style={styles.logoChangeBtn}>{form.logo ? 'Cambiar logo' : 'Agregar logo'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Datos ── */}
          <CAMPO label="Nombre" required>
            <TextInput
              style={[styles.input, errors.nombre && styles.inputError]}
              value={form.nombre}
              onChangeText={v => set('nombre', v)}
              placeholder="Nombre del comercio"
              placeholderTextColor={COLORS.gray}
            />
            {errors.nombre && <Text style={styles.errorTxt}>{errors.nombre}</Text>}
          </CAMPO>

          <CAMPO label="Descripción">
            <TextInput
              style={[styles.input, styles.inputMulti]}
              value={form.descripcion}
              onChangeText={v => set('descripcion', v)}
              placeholder="Breve descripción de tu comercio"
              placeholderTextColor={COLORS.gray}
              multiline
              numberOfLines={3}
            />
          </CAMPO>

          <CAMPO label="Dirección" required>
            <TextInput
              style={[styles.input, errors.direccion && styles.inputError]}
              value={form.direccion}
              onChangeText={v => set('direccion', v)}
              placeholder="Ej: Av. San Martín 450"
              placeholderTextColor={COLORS.gray}
            />
            {errors.direccion && <Text style={styles.errorTxt}>{errors.direccion}</Text>}
          </CAMPO>

          <CAMPO label="Teléfono">
            <TextInput
              style={styles.input}
              value={form.telefono}
              onChangeText={v => set('telefono', v)}
              placeholder="Ej: 2390 123456"
              placeholderTextColor={COLORS.gray}
              keyboardType="phone-pad"
            />
          </CAMPO>

          <CAMPO label="Tipo de comercio">
            <View style={styles.tiposRow}>
              {TIPOS.map(t => (
                <TouchableOpacity
                  key={t}
                  style={[styles.tipoBtn, form.tipo === t && styles.tipoBtnActivo]}
                  onPress={() => set('tipo', t)}
                >
                  <Text style={[styles.tipoBtnTxt, form.tipo === t && styles.tipoBtnTxtActivo]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </CAMPO>

          <View style={styles.sectionDivider}>
            <Text style={styles.sectionDividerTxt}>Redes sociales</Text>
          </View>
          <Text style={styles.temaHint}>
            Opcional. Se muestran como links en tu comercio para que los clientes te sigan.
          </Text>
          {[
            { key: 'instagram', label: 'Instagram', placeholder: '@tucomercio o link completo', keyboard: 'default' },
            { key: 'facebook', label: 'Facebook', placeholder: 'tucomercio o link completo', keyboard: 'default' },
            { key: 'whatsapp', label: 'WhatsApp', placeholder: '5492390123456', keyboard: 'phone-pad' },
            { key: 'tiktok', label: 'TikTok', placeholder: '@tucomercio', keyboard: 'default' },
            { key: 'web', label: 'Sitio web', placeholder: 'www.tucomercio.com', keyboard: 'default' },
          ].map((red) => (
            <CAMPO key={red.key} label={red.label}>
              <TextInput
                style={styles.input}
                value={(form.redesSociales || {})[red.key] || ''}
                onChangeText={(v) => setRedes(red.key, v)}
                placeholder={red.placeholder}
                placeholderTextColor={COLORS.gray}
                autoCapitalize="none"
                keyboardType={red.keyboard}
              />
            </CAMPO>
          ))}

          {/* ── Horarios por día ── */}
          <View style={styles.sectionDivider}>
            <Text style={styles.sectionDividerTxt}>Horarios por día</Text>
          </View>

          {DIAS.map(({ key, label }) => {
            const dia = form.horariosSemana?.[key] || { abierto: false, apertura: '', cierre: '' };
            return (
              <View key={key} style={styles.diaRow}>
                <View style={styles.diaHeader}>
                  <Text style={[styles.diaNombre, !dia.abierto && styles.diaNombreCerrado]}>{label}</Text>
                  <View style={styles.diaSwitch}>
                    <Text style={styles.diaSwitchLabel}>{dia.abierto ? 'Abierto' : 'Cerrado'}</Text>
                    <Switch
                      value={!!dia.abierto}
                      onValueChange={v => setHorarioDia(key, 'abierto', v)}
                      trackColor={{ false: COLORS.grayMid, true: COLORS.primary + '88' }}
                      thumbColor={dia.abierto ? COLORS.primary : COLORS.gray}
                    />
                  </View>
                </View>
                {dia.abierto && (
                  <View style={styles.diaHorarios}>
                    <View style={styles.diaHorarioField}>
                      <Text style={styles.diaHorarioLabel}>Apertura</Text>
                      <TextInput
                        style={styles.diaInput}
                        value={dia.apertura || ''}
                        onChangeText={v => setHorarioDia(key, 'apertura', v)}
                        placeholder="09:00"
                        placeholderTextColor={COLORS.gray}
                      />
                    </View>
                    <Text style={styles.diaHorarioSep}>—</Text>
                    <View style={styles.diaHorarioField}>
                      <Text style={styles.diaHorarioLabel}>Cierre</Text>
                      <TextInput
                        style={styles.diaInput}
                        value={dia.cierre || ''}
                        onChangeText={v => setHorarioDia(key, 'cierre', v)}
                        placeholder="22:00"
                        placeholderTextColor={COLORS.gray}
                      />
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {/* ── Diseño del card ── */}
          <View style={styles.sectionDivider}>
            <Text style={styles.sectionDividerTxt}>Diseño del card</Text>
          </View>

          <Text style={styles.temaHint}>
            Elegí un tema para personalizar cómo aparece tu comercio en el inicio. El cambio se ve en la vista previa de arriba.
          </Text>

          <View style={styles.temasGrid}>
            {TEMAS.map(tema => (
              <TouchableOpacity
                key={tema.id}
                style={[styles.temaBtn, temaActivo(tema) && styles.temaBtnActivo]}
                onPress={() => aplicarTema(tema)}
                activeOpacity={0.75}
              >
                {/* Muestra los 3 colores del tema */}
                <View style={styles.temaColores}>
                  <View style={[styles.temaColorCircle, { backgroundColor: tema.colorFondo, borderWidth: 1, borderColor: '#ccc' }]} />
                  <View style={[styles.temaColorCircle, { backgroundColor: tema.colorAccento }]} />
                  <View style={[styles.temaColorCircle, { backgroundColor: tema.colorTexto, borderWidth: 1, borderColor: '#ccc' }]} />
                </View>
                <Text style={[styles.temaNombre, temaActivo(tema) && styles.temaNombreActivo]}>
                  {tema.nombre}
                </Text>
                {temaActivo(tema) && <Text style={styles.temaCheck}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.guardarBtn, guardando && { opacity: 0.6 }]}
            onPress={guardar}
            disabled={guardando}
          >
            {guardando
              ? <ActivityIndicator color={COLORS.white} />
              : <Text style={styles.guardarBtnTxt}>Guardar cambios</Text>
            }
          </TouchableOpacity>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

// ── Estilos preview ──────────────────────────────────────────────────────────
const pv = StyleSheet.create({
  modeLabel:    { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
  // Lista
  card:         { borderRadius: 16, overflow: 'hidden', borderWidth: 1, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4 },
  listImage:    { width: '100%', aspectRatio: 16/9 },
  estadoBadge:  { position: 'absolute', top: 8, right: 8, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  estadoTxt:    { fontSize: 10, fontWeight: '800', color: '#fff' },
  body:         { padding: 12 },
  nameRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 },
  name:         { fontSize: 15, fontWeight: '800', flex: 1, marginRight: 8 },
  tipo:         { fontSize: 11, fontWeight: '700' },
  desc:         { fontSize: 12, marginBottom: 6 },
  meta:         { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaItem:     { fontSize: 11 },
  metaDot:      { fontSize: 11 },
  // Grilla
  gridCard:     { borderRadius: 14, overflow: 'hidden', borderWidth: 1, elevation: 2 },
  gridImage:    { width: '100%', aspectRatio: 16/9 },
  gridDot:      { position: 'absolute', top: 7, right: 7, width: 9, height: 9, borderRadius: 5 },
  gridBody:     { padding: 8 },
  gridName:     { fontSize: 12, fontWeight: '700', marginBottom: 2 },
  gridTipo:     { fontSize: 10, fontWeight: '600', marginBottom: 2 },
  gridRating:   { fontSize: 11 },
});

// ── Estilos pantalla ─────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: COLORS.background },
  center:           { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:           { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, backgroundColor: COLORS.white, borderBottomWidth: 1, borderBottomColor: COLORS.grayMid },
  backBtn:          { width: 60 },
  backIcon:         { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:      { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  saveBtn:          { fontSize: 15, fontWeight: '700', color: COLORS.primary, width: 70, textAlign: 'right' },
  scroll:           { padding: 20, paddingBottom: 48 },
  // Preview
  previewSection:   { marginBottom: 24 },
  previewLabel:     { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  // Foto portada
  fotoLabel:             { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 8 },
  fotoPortada:           { width: '100%', height: 180, backgroundColor: COLORS.grayLight, borderRadius: 14, overflow: 'hidden', marginBottom: 20 },
  fotoPortadaImg:        { width: '100%', height: '100%' },
  fotoPortadaPlaceholder:{ flex: 1, justifyContent: 'center', alignItems: 'center' },
  fotoPortadaTexto:      { fontSize: 15, fontWeight: '700', color: COLORS.textSecondary, marginTop: 8 },
  fotoPortadaHint:       { fontSize: 12, color: COLORS.gray, marginTop: 4 },
  fotoPortadaOverlay:    { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.45)', paddingVertical: 10, alignItems: 'center' },
  fotoPortadaOverlayTxt: { color: COLORS.white, fontSize: 14, fontWeight: '700' },
  // Logo
  logoRow:               { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 20 },
  logoCircle:            { width: 88, height: 88, borderRadius: 44, overflow: 'hidden', backgroundColor: COLORS.grayLight, borderWidth: 2, borderColor: COLORS.grayMid },
  logoCircleImg:         { width: '100%', height: '100%' },
  logoCirclePlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  logoCircleOverlay:     { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  logoInfo:              { flex: 1 },
  logoInfoTxt:           { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 3 },
  logoInfoHint:          { fontSize: 12, color: COLORS.textSecondary, marginBottom: 8 },
  logoChangeBtn:         { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  // Campos
  field:            { marginBottom: 16 },
  label:            { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 6 },
  input:            { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.grayMid, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: COLORS.textPrimary },
  inputMulti:       { minHeight: 80, textAlignVertical: 'top' },
  inputError:       { borderColor: COLORS.error },
  errorTxt:         { fontSize: 12, color: COLORS.error, marginTop: 4 },
  row:              { flexDirection: 'row' },
  tiposRow:         { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipoBtn:          { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: COLORS.grayMid },
  tipoBtnActivo:    { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '12' },
  tipoBtnTxt:       { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  tipoBtnTxtActivo: { color: COLORS.primary },
  // Sección diseño
  sectionDivider:   { borderTopWidth: 1, borderTopColor: COLORS.grayMid, paddingTop: 20, marginTop: 4, marginBottom: 12 },
  sectionDividerTxt:{ fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  temaHint:         { fontSize: 13, color: COLORS.textSecondary, marginBottom: 16, lineHeight: 18 },
  temasGrid:        { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 },
  temaBtn:          { width: '30%', borderRadius: 12, borderWidth: 2, borderColor: COLORS.grayMid, backgroundColor: COLORS.white, padding: 8, alignItems: 'center' },
  temaBtnActivo:    { borderColor: COLORS.primary, backgroundColor: COLORS.primary + '0D' },
  temaColores:      { flexDirection: 'row', gap: 4, marginBottom: 6 },
  temaColorCircle:  { width: 18, height: 18, borderRadius: 9 },
  temaNombre:       { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary, textAlign: 'center' },
  temaNombreActivo: { color: COLORS.primary },
  temaCheck:        { fontSize: 12, color: COLORS.primary, fontWeight: '800', marginTop: 2 },
  // Horarios por día
  diaRow:            { backgroundColor: COLORS.white, borderRadius: 12, borderWidth: 1, borderColor: COLORS.grayMid, padding: 12, marginBottom: 8 },
  diaHeader:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  diaNombre:         { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  diaNombreCerrado:  { color: COLORS.textSecondary },
  diaSwitch:         { flexDirection: 'row', alignItems: 'center', gap: 8 },
  diaSwitchLabel:    { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  diaHorarios:       { flexDirection: 'row', alignItems: 'flex-end', marginTop: 12, gap: 8 },
  diaHorarioField:   { flex: 1 },
  diaHorarioLabel:   { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 4 },
  diaInput:          { backgroundColor: COLORS.grayLight, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: COLORS.textPrimary, textAlign: 'center' },
  diaHorarioSep:     { fontSize: 18, color: COLORS.textSecondary, paddingBottom: 8 },
  // Guardar
  guardarBtn:       { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  guardarBtnTxt:    { color: COLORS.white, fontSize: 16, fontWeight: '800' },
});

export default MiComercioScreen;
