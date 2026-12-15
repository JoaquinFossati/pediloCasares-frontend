/*
 * Ajuste global de layout: hace que TODAS las pantallas respeten
 * status bar / notch y barra de gestos, sin importar el dispositivo.
 *
 * Uso: node scripts/fix-layout.js
 * Idempotente: se puede volver a correr.
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'src');
const SCREENS_DIR = path.join(SRC, 'screens');
const COMMON_DIR = path.join(SRC, 'components', 'common');

function commonImport(file) {
  const rel = path.relative(path.dirname(file), COMMON_DIR).replace(/\\/g, '/');
  return rel.startsWith('.') ? rel : `./${rel}`;
}

function resolveSafeAreaImports(source, file) {
  if (!/from ['"]react-native-safe-area-context['"]/.test(source)) return source;
  const wrapperPath = commonImport(file);

  return source.replace(
    /import\s*\{([^}]*)\}\s*from\s*['"]react-native-safe-area-context['"];?/g,
    (_match, names) => {
      const imported = names.split(',').map((x) => x.trim()).filter(Boolean);
      const hasSafeArea = imported.includes('SafeAreaView');
      const hasInsets = imported.includes('useSafeAreaInsets');
      const cleaned = imported.filter((x) => x !== 'SafeAreaView' && x !== 'useSafeAreaInsets');
      const parts = [];
      if (cleaned.length) parts.push(`import { ${cleaned.join(', ')} } from 'react-native-safe-area-context';`);
      if (hasSafeArea) parts.push(`import SafeAreaView from '${wrapperPath}/SafeAreaView';`);
      if (hasInsets) {
        parts.push(`import { useSafeAreaInsets as useLayoutInsets } from '${wrapperPath}/SafeAreaView';`);
      }
      return parts.join('\n');
    }
  );
}

function applyInsets(source) {
  if (!/\buseSafeAreaInsets\b/.test(source)) return source;
  return source.replace(/\buseSafeAreaInsets\s*\(/g, 'useLayoutInsets(');
}

function adaptAuth(source, file) {
  if (!/screens[\\/]auth/.test(file)) return source;
  if (!/SafeAreaView/.test(source)) {
    const wrapperPath = commonImport(file);
    source = source.replace(
      /import \{ COLORS \} from '\.\.\/\.\.\/constants';/,
      (m) => `${m}\nimport SafeAreaView from '${wrapperPath}/SafeAreaView';`
    );
    source = source.replace(/(<KeyboardAvoidingView[^>]*>)/, `<SafeAreaView style={{ flex: 1 }}>\n    $1`);
    source = source.replace(/(<\/KeyboardAvoidingView>)/, `$1\n    </SafeAreaView>`);
    source = source.replace(/marginTop:\s*60\b/, 'marginTop: 24');
    source = source.replace(/marginTop:\s*16\b/, 'marginTop: 8');
  }
  if (/LoginScreen\.js|RegisterScreen\.js/.test(path.basename(file))) {
    source = source.replace(
      /logoHeader:\s*\{\s*width:\s*260,\s*height:\s*110,\s*marginBottom:\s*24\s*\}/,
      'logoHeader: { width: 220, height: 94, marginBottom: 16 }'
    );
  }
  return source;
}

function adaptFixedBottomOffsets(source) {
  // Los footers flotantes deben dejar espacio para la barra de gestos.
  source = source.replace(
    /contentContainerStyle=\{\{ paddingBottom: 160 \}\}/g,
    'contentContainerStyle={{ paddingBottom: 160 + Math.max(0, bottomInset) }}'
  );
  source = source.replace(
    /contentContainerStyle=\{\{ paddingBottom: 100 \}\}/g,
    'contentContainerStyle={{ paddingBottom: 100 + Math.max(0, bottomInset) }}'
  );
  source = source.replace(
    /<View style=\{\[styles\.footer, \{ padding: 20, paddingBottom: 20 \+ bottomInset \}\]\}>/g,
    '<View style={[styles.footer, { padding: 20, paddingBottom: Math.max(20, bottomInset + 12) }]}>'
  );
  source = source.replace(
    /<View style=\{\[styles\.footer, \{ padding: 16, paddingBottom: 16 \+ bottomInset \}\]\}>/g,
    '<View style={[styles.footer, { padding: 16, paddingBottom: Math.max(16, bottomInset + 10) }]}>'
  );
  source = source.replace(
    /bottom: 24 \+ bottomInset/g,
    'bottom: Math.max(24, bottomInset + 12)'
  );
  return source;
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

let changed = 0;
for (const file of walk(SCREENS_DIR)) {
  const original = fs.readFileSync(file, 'utf8');
  let source = resolveSafeAreaImports(original, file);
  source = applyInsets(source);
  source = adaptAuth(source, file);
  source = adaptFixedBottomOffsets(source);
  if (source !== original) {
    fs.writeFileSync(file, source, 'utf8');
    changed++;
  }
}
console.log('archivos actualizados:', changed);
