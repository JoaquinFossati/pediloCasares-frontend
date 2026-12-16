import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Alert,
  ActivityIndicator, ScrollView, FlatList,
} from 'react-native';
import SafeAreaView from '../../components/common/SafeAreaView';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { FontAwesomeIcon } from '@fortawesome/react-native-fontawesome';
import { faFileArrowUp, faCircleCheck, faTriangleExclamation, faTrashCan, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { productosAPI } from '../../api';
import { COLORS, fp } from '../../constants';

// â”€â”€ Parser CSV simple â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const parseCSV = (texto) => {
  const lineas = texto
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);

  if (lineas.length < 2) return { error: 'El archivo debe tener al menos una fila de encabezado y una de datos.' };

  // Detectar separador (, o ;)
  const sep = lineas[0].includes(';') ? ';' : ',';

  const encabezados = lineas[0].split(sep).map(h => h.trim().toLowerCase().replace(/['"]/g, ''));

  const idx = {
    nombre:      encabezados.indexOf('nombre'),
    precio:      encabezados.indexOf('precio'),
    categoria:   encabezados.indexOf('categoria'),
    descripcion: encabezados.indexOf('descripcion'),
  };

  if (idx.nombre === -1 || idx.precio === -1) {
    return { error: 'El archivo debe tener columnas "nombre" y "precio" como mínimo.' };
  }

  const productos = [];
  for (let i = 1; i < lineas.length; i++) {
    const cols = lineas[i].split(sep).map(c => c.trim().replace(/^["']|["']$/g, ''));
    const nombre = cols[idx.nombre] || '';
    const precio = parseFloat((cols[idx.precio] || '0').replace(',', '.'));
    if (!nombre || isNaN(precio)) continue;
    productos.push({
      nombre,
      precio,
      categoria:   idx.categoria   !== -1 ? cols[idx.categoria]   || '' : '',
      descripcion: idx.descripcion !== -1 ? cols[idx.descripcion] || '' : '',
    });
  }

  if (!productos.length) return { error: 'No se encontraron filas válidas en el archivo.' };
  return { productos };
};

// â”€â”€ Plantilla de ejemplo â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const TEMPLATE = `nombre,precio,categoria,descripcion
Milanesa de pollo,850,Platos principales,Con papas fritas
Hamburguesa simple,700,Hamburguesas,Pan brioche con cheddar
Coca-Cola 500ml,400,Bebidas,`;

const ImportarProductosScreen = ({ navigation }) => {
  const [preview, setPreview]     = useState(null);   // [{nombre,precio,categoria,descripcion}]
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado]   = useState(null);  // {creados, errores[]}

  const seleccionarArchivo = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/plain', 'application/vnd.ms-excel',
               'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        copyToCacheDirectory: true,
      });
      if (res.canceled) return;

      const uri = res.assets[0].uri;
      const nombre = res.assets[0].name || '';

      // Solo soportamos CSV/TXT por ahora (xlsx requiere librería nativa)
      if (nombre.toLowerCase().endsWith('.xlsx')) {
        Alert.alert('Formato no soportado', 'Por ahora usá el formato CSV (.csv). Podés exportarlo desde Excel con "Guardar como → CSV".');
        return;
      }

      const contenido = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
      const { productos, error } = parseCSV(contenido);
      if (error) {
        Alert.alert('Error en el archivo', error);
        return;
      }
      setPreview(productos);
      setResultado(null);
    } catch (err) {
      Alert.alert('Error', 'No se pudo leer el archivo.');
    }
  };

  const handleImportar = async () => {
    if (!preview?.length) return;
    setImportando(true);
    try {
      const { data } = await productosAPI.importar(preview);
      setResultado(data);
      setPreview(null);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || 'No se pudo importar');
    } finally {
      setImportando(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <FontAwesomeIcon icon={faArrowLeft} size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Importar productos</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Instrucciones */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>¿Cómo funciona?</Text>
          <Text style={styles.infoTxt}>
            1. Creá un archivo CSV con tus productos{'\n'}
            2. Las columnas requeridas son <Text style={styles.bold}>nombre</Text> y <Text style={styles.bold}>precio</Text>{'\n'}
            3. Opcionales: <Text style={styles.bold}>categoria</Text> y <Text style={styles.bold}>descripcion</Text>{'\n'}
            4. Seleccioná el archivo y confirmá la importación
          </Text>
        </View>

        {/* Plantilla */}
        <View style={styles.templateCard}>
          <Text style={styles.templateTitle}>Ejemplo de formato</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Text style={styles.templateCode}>{TEMPLATE}</Text>
          </ScrollView>
          <Text style={styles.templateHint}>
            Si usás Excel: Archivo → Guardar como → CSV UTF-8
          </Text>
        </View>

        {/* BotÃ³n seleccionar */}
        {!preview && !resultado && (
          <TouchableOpacity style={styles.pickBtn} onPress={seleccionarArchivo}>
            <FontAwesomeIcon icon={faFileArrowUp} size={22} color={COLORS.white} style={{ marginRight: 10 }} />
            <Text style={styles.pickBtnTxt}>Seleccionar archivo CSV</Text>
          </TouchableOpacity>
        )}

        {/* Preview de productos */}
        {preview && (
          <View style={styles.section}>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionTitle}>{preview.length} productos encontrados</Text>
              <TouchableOpacity onPress={() => setPreview(null)}>
                <FontAwesomeIcon icon={faTrashCan} size={16} color={COLORS.error} />
              </TouchableOpacity>
            </View>
            {preview.map((p, i) => (
              <View key={i} style={styles.previewRow}>
                <View style={styles.previewInfo}>
                  <Text style={styles.previewNombre}>{p.nombre}</Text>
                  {p.categoria ? <Text style={styles.previewCat}>{p.categoria}</Text> : null}
                  {p.descripcion ? <Text style={styles.previewDesc} numberOfLines={1}>{p.descripcion}</Text> : null}
                </View>
                <Text style={styles.previewPrecio}>${fp(p.precio)}</Text>
              </View>
            ))}

            <TouchableOpacity
              style={[styles.importarBtn, importando && styles.btnDisabled]}
              onPress={handleImportar}
              disabled={importando}
            >
              {importando
                ? <ActivityIndicator color={COLORS.white} />
                : <Text style={styles.importarBtnTxt}>Importar {preview.length} productos</Text>
              }
            </TouchableOpacity>

            <TouchableOpacity style={styles.cambiarBtn} onPress={seleccionarArchivo}>
              <Text style={styles.cambiarBtnTxt}>Cambiar archivo</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Resultado */}
        {resultado && (
          <View style={styles.section}>
            <View style={styles.resultadoHeader}>
              <FontAwesomeIcon icon={faCircleCheck} size={32} color={COLORS.success} />
              <Text style={styles.resultadoTitle}>Importación completada</Text>
            </View>
            <View style={styles.resultadoRow}>
              <Text style={styles.resultadoLabel}>Productos creados</Text>
              <Text style={[styles.resultadoVal, { color: COLORS.success }]}>{resultado.creados}</Text>
            </View>
            {resultado.errores?.length > 0 && (
              <View style={styles.erroresBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                  <FontAwesomeIcon icon={faTriangleExclamation} size={14} color={COLORS.warning} />
                  <Text style={styles.erroresTitle}>{resultado.errores.length} filas con error</Text>
                </View>
                {resultado.errores.map((e, i) => (
                  <Text key={i} style={styles.errorItem}>· {e}</Text>
                ))}
              </View>
            )}
            <TouchableOpacity style={styles.pickBtn} onPress={seleccionarArchivo}>
              <Text style={styles.pickBtnTxt}>Importar otro archivo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.volverBtn} onPress={() => navigation.goBack()}>
              <Text style={styles.volverBtnTxt}>Ver mis productos</Text>
            </TouchableOpacity>
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: COLORS.background },
  header:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: COLORS.white, elevation: 2 },
  backBtn:        { padding: 4, marginRight: 12 },
  backIcon:       { fontSize: 22, color: COLORS.textPrimary },
  headerTitle:    { fontSize: 18, fontWeight: '700', color: COLORS.textPrimary },
  scroll:         { padding: 16, paddingBottom: 40 },
  infoCard:       { backgroundColor: '#EFF6FF', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#BFDBFE' },
  infoTitle:      { fontSize: 15, fontWeight: '700', color: '#1E40AF', marginBottom: 8 },
  infoTxt:        { fontSize: 13, color: '#1E40AF', lineHeight: 20 },
  bold:           { fontWeight: '800' },
  templateCard:   { backgroundColor: COLORS.white, borderRadius: 14, padding: 16, marginBottom: 16, elevation: 1 },
  templateTitle:  { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textTransform: 'uppercase', marginBottom: 10 },
  templateCode:   { fontFamily: 'monospace', fontSize: 12, color: COLORS.textPrimary, lineHeight: 20, backgroundColor: COLORS.grayLight, padding: 10, borderRadius: 8 },
  templateHint:   { fontSize: 12, color: COLORS.textSecondary, marginTop: 10, fontStyle: 'italic' },
  pickBtn:        { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  pickBtnTxt:     { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  section:        { backgroundColor: COLORS.white, borderRadius: 16, padding: 16, elevation: 2 },
  sectionRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle:   { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
  previewRow:     { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: COLORS.grayLight, paddingVertical: 10 },
  previewInfo:    { flex: 1, marginRight: 8 },
  previewNombre:  { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  previewCat:     { fontSize: 12, color: COLORS.primary, marginTop: 2 },
  previewDesc:    { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  previewPrecio:  { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  importarBtn:    { backgroundColor: COLORS.success, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
  importarBtnTxt: { color: COLORS.white, fontSize: 16, fontWeight: '800' },
  cambiarBtn:     { alignItems: 'center', paddingVertical: 12 },
  cambiarBtnTxt:  { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  btnDisabled:    { opacity: 0.5 },
  resultadoHeader:{ alignItems: 'center', marginBottom: 16, gap: 8 },
  resultadoTitle: { fontSize: 18, fontWeight: '800', color: COLORS.textPrimary },
  resultadoRow:   { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.grayLight },
  resultadoLabel: { fontSize: 14, color: COLORS.textSecondary },
  resultadoVal:   { fontSize: 16, fontWeight: '800' },
  erroresBox:     { backgroundColor: '#FEF3C7', borderRadius: 12, padding: 12, marginTop: 12 },
  erroresTitle:   { fontSize: 13, fontWeight: '700', color: '#92400E' },
  errorItem:      { fontSize: 12, color: '#92400E', marginTop: 4 },
  volverBtn:      { borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  volverBtnTxt:   { color: COLORS.primary, fontSize: 15, fontWeight: '700' },
});

export default ImportarProductosScreen;
