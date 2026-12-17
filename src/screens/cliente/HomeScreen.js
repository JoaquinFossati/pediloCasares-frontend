import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, TextInput,
  StyleSheet, RefreshControl, ActivityIndicator, Image, ScrollView,
  DeviceEventEmitter,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faList, faTableCells, faShop, faSackDollar, faStar, faHeart } from '@fortawesome/free-solid-svg-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { comerciosAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';
import StatsBar from '../../components/common/StatsBar';
import { COLORS, fp } from '../../constants';

const FAVORITOS_KEY = 'comercios_favoritos';

const CATEGORIAS = ['Todos', 'Comida', 'Bebidas', 'Farmacia', 'Supermercado', 'Otros'];


const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

const estaAbiertoAhora = (comercio) => {
  if (comercio.estado !== 'abierto') return false;
  const hs = comercio.horariosSemana;
  if (!hs) return true;
  const now = new Date();
  const diaConfig = hs[DIAS_SEMANA[now.getDay()]];
  if (!diaConfig || !diaConfig.abierto) return false;
  if (!diaConfig.apertura || !diaConfig.cierre) return true;
  const [aH, aM] = diaConfig.apertura.split(':').map(Number);
  const [cH, cM] = diaConfig.cierre.split(':').map(Number);
  const minutos = now.getHours() * 60 + now.getMinutes();
  return minutos >= aH * 60 + aM && minutos < cH * 60 + cM;
};

// ── Card grande (lista vertical) ────────────────────────────────────────────
const EstadoBadge = ({ abierto }) => (
  <View style={[styles.badge, { backgroundColor: abierto ? COLORS.success : COLORS.gray }]}>
    <Text style={styles.badgeText}>{abierto ? 'ABIERTO' : 'CERRADO'}</Text>
  </View>
);

const ComercioCard = ({ comercio, onPress, esFavorito, onToggleFavorito }) => {
  const bg      = comercio.colorFondo   || COLORS.white;
  const txt     = comercio.colorTexto   || COLORS.textPrimary;
  const accento = comercio.colorAccento || COLORS.primary;
  return (
    <TouchableOpacity style={[styles.card, { backgroundColor: bg, borderColor: accento + '33', borderWidth: 1 }]} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.cardImageContainer}>
        {comercio.foto
          ? <Image source={{ uri: comercio.foto }} style={styles.cardImage} />
          : <View style={[styles.cardImage, styles.cardImagePlaceholder, { backgroundColor: accento + '22' }]}>
              <FontAwesomeIcon icon={faShop} size={48} color={COLORS.grayMid} />
            </View>
        }
        <EstadoBadge abierto={estaAbiertoAhora(comercio)} />
        <TouchableOpacity style={styles.heartBtn} onPress={() => onToggleFavorito?.(comercio.id)}>
          <FontAwesomeIcon icon={faHeart} size={16} color={esFavorito ? '#E53E3E' : 'rgba(255,255,255,0.6)'} />
        </TouchableOpacity>
      </View>
      <View style={styles.cardBody}>
        <View style={[styles.cardLogo, { borderColor: bg, backgroundColor: accento + '22' }]}>
          {comercio.logo
            ? <Image source={{ uri: comercio.logo }} style={styles.cardLogoImg} />
            : <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <FontAwesomeIcon icon={faShop} size={22} color={COLORS.grayMid} />
              </View>
          }
        </View>
        <View style={styles.cardInfo}>
          <View style={styles.cardNameRow}>
            <Text style={[styles.cardName, { color: txt }]}>{comercio.nombre}</Text>
            {comercio.tipo && <Text style={[styles.cardTipo, { color: accento }]}>{comercio.tipo}</Text>}
          </View>
          <Text style={[styles.cardDesc, { color: txt + 'CC' }]} numberOfLines={1}>{comercio.descripcion}</Text>
          <View style={styles.cardMeta}>
            <FontAwesomeIcon icon={faStar} size={11} color={txt + 'AA'} style={{ marginRight: 2 }} />
            <Text style={[styles.cardMetaItem, { color: txt + 'AA' }]}>{comercio.rating?.toFixed(1) || '—'}</Text>
            <Text style={[styles.cardMetaDot, { color: txt + '66' }]}>·</Text>
            <FontAwesomeIcon icon={faSackDollar} size={11} color={txt + 'AA'} style={{ marginRight: 2 }} />
            <Text style={[styles.cardMetaItem, { color: txt + 'AA' }]}>Envío ${fp(comercio.costoEnvioEfectivo ?? comercio.costoEnvio ?? 0)}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

// ── Card grilla (2 columnas) ─────────────────────────────────────────────────
const ComercioCardGrid = ({ comercio, onPress, esFavorito, onToggleFavorito }) => {
  const bg      = comercio.colorFondo   || COLORS.white;
  const txt     = comercio.colorTexto   || COLORS.textPrimary;
  const accento = comercio.colorAccento || COLORS.primary;
  return (
    <TouchableOpacity style={[styles.gridCard, { backgroundColor: bg, borderColor: accento + '33', borderWidth: 1 }]} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.gridImageContainer}>
        {comercio.foto
          ? <Image source={{ uri: comercio.foto }} style={styles.gridImage} />
          : <View style={[styles.gridImage, styles.gridImagePlaceholder, { backgroundColor: accento + '22' }]}>
              <FontAwesomeIcon icon={faShop} size={32} color={COLORS.grayMid} />
            </View>
        }
        <View style={[styles.gridBadgeDot, { backgroundColor: estaAbiertoAhora(comercio) ? COLORS.success : COLORS.gray }]} />
        <TouchableOpacity style={styles.heartBtnSm} onPress={() => onToggleFavorito?.(comercio.id)}>
          <FontAwesomeIcon icon={faHeart} size={13} color={esFavorito ? '#E53E3E' : 'rgba(255,255,255,0.6)'} />
        </TouchableOpacity>
      </View>
      <View style={styles.gridBody}>
        <View style={[styles.gridLogo, { borderColor: bg, backgroundColor: accento + '22' }]}>
          {comercio.logo
            ? <Image source={{ uri: comercio.logo }} style={styles.gridLogoImg} />
            : <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: 20 }}>🏪</Text>
              </View>
          }
        </View>
        <View style={styles.gridInfo}>
          <Text style={[styles.gridName, { color: txt }]} numberOfLines={2}>{comercio.nombre}</Text>
          {comercio.tipo && <Text style={[styles.gridTipo, { color: accento }]} numberOfLines={1}>{comercio.tipo}</Text>}
          <Text style={[styles.gridRating, { color: txt + 'AA' }]}>★ {comercio.rating?.toFixed(1) || '—'}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

// ── Card horizontal (scroll por categoría) ───────────────────────────────────
const ComercioCardH = ({ comercio, onPress, esFavorito, onToggleFavorito }) => {
  const bg      = comercio.colorFondo   || COLORS.white;
  const txt     = comercio.colorTexto   || COLORS.textPrimary;
  const accento = comercio.colorAccento || COLORS.primary;
  return (
    <TouchableOpacity style={[styles.hCard, { backgroundColor: bg, borderColor: accento + '33', borderWidth: 1 }]} onPress={onPress} activeOpacity={0.85}>
      <View style={styles.hImageContainer}>
        {comercio.foto
          ? <Image source={{ uri: comercio.foto }} style={styles.hImage} />
          : <View style={[styles.hImage, styles.hImagePlaceholder, { backgroundColor: accento + '22' }]}>
              <FontAwesomeIcon icon={faShop} size={32} color={COLORS.grayMid} />
            </View>
        }
        <View style={[styles.hBadgeDot, { backgroundColor: estaAbiertoAhora(comercio) ? COLORS.success : COLORS.gray }]} />
        <TouchableOpacity style={styles.heartBtnSm} onPress={() => onToggleFavorito?.(comercio.id)}>
          <FontAwesomeIcon icon={faHeart} size={13} color={esFavorito ? '#E53E3E' : 'rgba(255,255,255,0.6)'} />
        </TouchableOpacity>
      </View>
      <View style={styles.hBody}>
        <View style={[styles.hLogo, { borderColor: bg, backgroundColor: accento + '22' }]}>
          {comercio.logo
            ? <Image source={{ uri: comercio.logo }} style={styles.hLogoImg} />
            : <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ fontSize: 20 }}>🏪</Text>
              </View>
          }
        </View>
        <View style={styles.hInfo}>
          <Text style={[styles.hName, { color: txt }]} numberOfLines={2}>{comercio.nombre}</Text>
          <Text style={[styles.hMeta, { color: txt + 'AA' }]}>★ {comercio.rating?.toFixed(1) || '—'} · ${fp(comercio.costoEnvioEfectivo ?? comercio.costoEnvio ?? 0)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

// ── Sección por categoría ─────────────────────────────────────────────────────
const SeccionCategoria = ({ categoria, items, onVerTodos, onPressComer, favoritos, onToggleFavorito }) => (
  <View style={styles.seccion}>
    <View style={styles.secHeader}>
      <Text style={styles.secTitle}>{categoria}</Text>
      {onVerTodos && (
        <TouchableOpacity onPress={onVerTodos}>
          <Text style={styles.secLink}>Ver todos →</Text>
        </TouchableOpacity>
      )}
    </View>
    <FlatList keyboardShouldPersistTaps="handled"
      horizontal
      showsHorizontalScrollIndicator={false}
      data={items}
      keyExtractor={i => i.id}
      renderItem={({ item }) => (
        <ComercioCardH
          comercio={item}
          onPress={() => onPressComer(item)}
          esFavorito={favoritos?.has(item.id)}
          onToggleFavorito={onToggleFavorito}
        />
      )}
      contentContainerStyle={styles.secScroll}
    />
  </View>
);

// ── Screen ────────────────────────────────────────────────────────────────────
const HomeScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [comercios, setComerciosState] = useState([]);
  const [filtered, setFiltered]        = useState([]);
  const [search, setSearch]            = useState('');
  const [loading, setLoading]          = useState(true);
  const [refreshing, setRefreshing]    = useState(false);
  const [categoriaActiva, setCategoriaActiva] = useState('Todos');
  const [statsKey, setStatsKey]        = useState(0);
  const [vistaGrid, setVistaGrid]      = useState(false);
  const [mostrarCerrados, setMostrarCerrados] = useState(false);
  const [favoritos, setFavoritos]      = useState(new Set());
  const flatListRef = useRef(null);

  useEffect(() => {
    AsyncStorage.getItem(FAVORITOS_KEY)
      .then(raw => { if (raw) setFavoritos(new Set(JSON.parse(raw))); })
      .catch(() => {});
  }, []);

  const toggleFavorito = useCallback(async (id) => {
    setFavoritos(prev => {
      const nuevo = new Set(prev);
      if (nuevo.has(id)) nuevo.delete(id); else nuevo.add(id);
      AsyncStorage.setItem(FAVORITOS_KEY, JSON.stringify([...nuevo])).catch(() => {});
      return nuevo;
    });
  }, []);

  const fetchComerciosFn = async () => {
    try {
      const { data } = await comerciosAPI.listar();
      setComerciosState(data);
      setFiltered(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { fetchComerciosFn(); }, []);

  useEffect(() => {
    let result = comercios;
    if (!mostrarCerrados) {
      result = result.filter(c => estaAbiertoAhora(c));
    }
    if (categoriaActiva !== 'Todos') {
      result = result.filter(c => c.tipo === categoriaActiva);
    }
    if (search.trim()) {
      result = result.filter(c =>
        c.nombre.toLowerCase().includes(search.toLowerCase()) ||
        c.descripcion?.toLowerCase().includes(search.toLowerCase())
      );
    }
    setFiltered(result);
  }, [search, comercios, categoriaActiva, mostrarCerrados]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setStatsKey(k => k + 1);
    fetchComerciosFn();
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('scrollToTop', () => {
      flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return () => sub.remove();
  }, []);

  if (loading) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={COLORS.primary} />
    </View>
  );

  // Modo agrupado: cuando está en "Todos" y no hay búsqueda activa
  const showGrouped = categoriaActiva === 'Todos' && !search.trim();

  const goToComercio = (item) =>
    navigation.navigate('ComercioDetalle', { comercioId: item.id, nombre: item.nombre });

  const listHeader = (
    <>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.greeting}>Hola, {user?.nombre?.split(' ')[0]}</Text>
        <Text style={styles.subtitle}>¿Qué querés pedir hoy?</Text>
      </View>

      {/* Stats */}
      <StatsBar style={styles.statsBar} refreshKey={statsKey} />

      {/* Buscador */}
      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar comercio o comida..."
          placeholderTextColor={COLORS.gray}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Text style={styles.clearSearch}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Chips de categoría */}
      <ScrollView keyboardShouldPersistTaps="handled"
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoriasScroll}
        style={styles.categoriasContainer}
      >
        {CATEGORIAS.map(cat => (
          <TouchableOpacity
            key={cat}
            style={[styles.catChip, categoriaActiva === cat && styles.catChipActivo]}
            onPress={() => setCategoriaActiva(cat)}
          >
            <Text style={[styles.catChipTxt, categoriaActiva === cat && styles.catChipTxtActivo]}>
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Toggle mostrar cerrados — siempre visible debajo de los chips */}
      <TouchableOpacity
        style={styles.cerradosToggle}
        onPress={() => setMostrarCerrados(v => !v)}
        activeOpacity={0.7}
      >
        <View style={[styles.checkbox, mostrarCerrados && styles.checkboxActivo]}>
          {mostrarCerrados && <Text style={styles.checkmark}>✓</Text>}
        </View>
        <Text style={styles.cerradosLabel}>Mostrar comercios cerrados</Text>
      </TouchableOpacity>

      {/* ── Modo agrupado por categoría ── */}
      {showGrouped && (
        <View style={{ marginTop: 4 }}>
          {/* Sección de favoritos */}
          {(() => {
            const favItems = comercios.filter(c => favoritos.has(c.id) && (mostrarCerrados || estaAbiertoAhora(c)));
            if (!favItems.length) return null;
            return (
              <SeccionCategoria
                key="favoritos"
                categoria="❤️ Mis favoritos"
                items={favItems}
                onPressComer={goToComercio}
                favoritos={favoritos}
                onToggleFavorito={toggleFavorito}
              />
            );
          })()}
          {CATEGORIAS.filter(c => c !== 'Todos').map(cat => {
            const items = comercios.filter(c =>
              c.tipo === cat && (mostrarCerrados || estaAbiertoAhora(c))
            );
            if (!items.length) return null;
            return (
              <SeccionCategoria
                key={cat}
                categoria={cat}
                items={items}
                onVerTodos={() => setCategoriaActiva(cat)}
                onPressComer={goToComercio}
                favoritos={favoritos}
                onToggleFavorito={toggleFavorito}
              />
            );
          })}
        </View>
      )}

      {/* ── Modo lista/grilla (categoría seleccionada o búsqueda) ── */}
      {!showGrouped && (
        <View style={styles.vistaToggle}>
          <Text style={styles.vistaLabel}>{filtered.length} comercio{filtered.length !== 1 ? 's' : ''}</Text>
          <View style={styles.vistaBtns}>
            <TouchableOpacity
              style={[styles.vistaBtn, !vistaGrid && styles.vistaBtnActivo]}
              onPress={() => setVistaGrid(false)}
            >
              <FontAwesomeIcon icon={faList} size={15} color={!vistaGrid ? COLORS.primary : COLORS.gray} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.vistaBtn, vistaGrid && styles.vistaBtnActivo]}
              onPress={() => setVistaGrid(true)}
            >
              <FontAwesomeIcon icon={faTableCells} size={15} color={vistaGrid ? COLORS.primary : COLORS.gray} />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </>
  );

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <FlatList keyboardShouldPersistTaps="handled"
        key={vistaGrid ? 'grid' : 'list'}
        ref={flatListRef}
        // En modo agrupado el contenido está todo en el header; la lista queda vacía
        data={showGrouped ? [] : filtered}
        keyExtractor={item => item.id}
        numColumns={vistaGrid ? 2 : 1}
        renderItem={({ item }) => vistaGrid
          ? <ComercioCardGrid
              comercio={item}
              onPress={() => goToComercio(item)}
              esFavorito={favoritos.has(item.id)}
              onToggleFavorito={toggleFavorito}
            />
          : <ComercioCard
              comercio={item}
              onPress={() => goToComercio(item)}
              esFavorito={favoritos.has(item.id)}
              onToggleFavorito={toggleFavorito}
            />
        }
        columnWrapperStyle={vistaGrid ? styles.gridRow : undefined}
        ListHeaderComponent={listHeader}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
        ListEmptyComponent={
          !showGrouped ? (
            <View style={styles.empty}>
              <FontAwesomeIcon icon={faShop} size={48} color={COLORS.grayMid} />
              <Text style={styles.emptyText}>No hay comercios disponibles</Text>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center:    { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header:    { flexDirection: 'column', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  greeting:  { fontSize: 22, fontWeight: '800', color: COLORS.textPrimary },
  subtitle:  { fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  statsBar:        { marginHorizontal: 20, marginBottom: 14 },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, marginHorizontal: 20, marginBottom: 16, borderRadius: 14, paddingHorizontal: 14, elevation: 2, height: 48 },
  searchIcon:  { fontSize: 18, marginRight: 8 },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.textPrimary },
  clearSearch: { fontSize: 16, color: COLORS.gray, paddingLeft: 8 },
  // Chips de categoría
  categoriasContainer: { maxHeight: 48 },
  categoriasScroll:    { paddingHorizontal: 20, paddingBottom: 8, gap: 8 },
  catChip:             { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: COLORS.white, borderWidth: 1.5, borderColor: COLORS.grayMid },
  catChipActivo:       { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  catChipTxt:          { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  catChipTxtActivo:    { color: COLORS.white },
  // Lista plana
  list:     { paddingBottom: 24 },
  card:     { backgroundColor: COLORS.white, borderRadius: 16, marginBottom: 16, marginHorizontal: 20, elevation: 3 },
  cardImageContainer: { position: 'relative', borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' },
  cardImage: { width: '100%', aspectRatio: 16/9, backgroundColor: COLORS.grayLight },
  cardImagePlaceholder: { justifyContent: 'center', alignItems: 'center' },
  badge:     { position: 'absolute', top: 10, right: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  heartBtn:  { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 18, padding: 8 },
  heartBtnSm:{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 14, padding: 6 },
  badgeText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  cardBody:    { flexDirection: 'row', alignItems: 'flex-start', padding: 10 },
  cardLogo:    { width: 88, height: 88, borderRadius: 44, borderWidth: 3, overflow: 'hidden', marginTop: -52, elevation: 4, flexShrink: 0 },
  cardLogoImg: { width: '100%', height: '100%' },
  cardInfo:    { flex: 1, paddingLeft: 10, paddingTop: 4 },
  cardNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  cardName:    { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary, flex: 1 },
  cardTipo:    { fontSize: 11, fontWeight: '700', color: COLORS.primary, backgroundColor: COLORS.primary + '15', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  cardDesc:    { fontSize: 13, color: COLORS.textSecondary },
  cardMeta:    { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 4 },
  cardMetaItem:{ fontSize: 13, color: COLORS.textSecondary },
  cardMetaDot: { fontSize: 13, color: COLORS.grayMid },
  empty:       { alignItems: 'center', paddingTop: 60 },
  emptyText:   { fontSize: 16, color: COLORS.textSecondary, marginTop: 12 },
  // Toggle mostrar cerrados
  cerradosToggle: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  checkbox:       { width: 20, height: 20, borderRadius: 5, borderWidth: 2, borderColor: COLORS.grayMid, backgroundColor: COLORS.white, justifyContent: 'center', alignItems: 'center' },
  checkboxActivo: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  checkmark:      { color: COLORS.white, fontSize: 13, fontWeight: '900', lineHeight: 16 },
  cerradosLabel:  { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
  // Toggle vista
  vistaToggle:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 12, paddingHorizontal: 20 },
  vistaLabel:    { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  vistaBtns:     { flexDirection: 'row', gap: 4, backgroundColor: COLORS.white, borderRadius: 10, padding: 4, elevation: 1 },
  vistaBtn:      { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  vistaBtnActivo:{ backgroundColor: COLORS.primary + '20' },
  // Grid card (2 columnas)
  gridRow:             { gap: 12, marginHorizontal: 20 },
  gridCard:            { flex: 1, backgroundColor: COLORS.white, borderRadius: 14, marginBottom: 12, elevation: 3 },
  gridImageContainer:  { position: 'relative', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  gridImage:           { width: '100%', aspectRatio: 16/9, backgroundColor: COLORS.grayLight },
  gridImagePlaceholder:{ justifyContent: 'center', alignItems: 'center' },
  gridBadgeDot:        { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: COLORS.white },
  gridBody:            { flexDirection: 'row', alignItems: 'flex-start', padding: 8 },
  gridLogo:            { width: 68, height: 68, borderRadius: 34, borderWidth: 2.5, overflow: 'hidden', marginTop: -40, elevation: 3, flexShrink: 0 },
  gridLogoImg:         { width: '100%', height: '100%' },
  gridInfo:            { flex: 1, paddingLeft: 8, paddingTop: 4 },
  gridName:            { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 2 },
  gridTipo:            { fontSize: 11, color: COLORS.primary, fontWeight: '600', marginBottom: 3 },
  gridRating:          { fontSize: 11, color: COLORS.textSecondary },
  // Secciones agrupadas
  seccion:   { marginBottom: 24 },
  secHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12 },
  secTitle:  { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  secLink:   { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  secScroll: { paddingHorizontal: 20, paddingBottom: 8, paddingTop: 4, gap: 12 },
  // Card horizontal (scroll)
  hCard:            { width: 190, backgroundColor: COLORS.white, borderRadius: 14, elevation: 3, marginBottom: 4 },
  hImageContainer:  { position: 'relative', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  hImage:           { width: '100%', aspectRatio: 16/9, backgroundColor: COLORS.grayLight },
  hImagePlaceholder:{ justifyContent: 'center', alignItems: 'center' },
  hBadgeDot:        { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: COLORS.white },
  hBody:            { flexDirection: 'row', alignItems: 'flex-start', padding: 8 },
  hLogo:            { width: 68, height: 68, borderRadius: 34, borderWidth: 2.5, overflow: 'hidden', marginTop: -40, elevation: 3, flexShrink: 0 },
  hLogoImg:         { width: '100%', height: '100%' },
  hInfo:            { flex: 1, paddingLeft: 8, paddingTop: 4 },
  hName:            { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 4 },
  hMeta:            { fontSize: 11, color: COLORS.textSecondary },
});

export default HomeScreen;
