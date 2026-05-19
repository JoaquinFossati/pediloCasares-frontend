// URL del backend en producción (Railway). Cambiar cuando esté desplegado.
const PROD_URL = 'https://pedilocasares-backend-production.up.railway.app';
// IP local para desarrollo. Cambiar si tu IP de red cambia.
const DEV_URL  = 'http://192.168.100.160:3000';

const BASE_URL = __DEV__ ? DEV_URL : PROD_URL;

export const API_URL = `${BASE_URL}/api`;

/** Formatea un número como precio sin decimales. Ej: 1200.50 → "1200" */
export const fp = (n) => Math.round(parseFloat(n) || 0).toString();

/** Devuelve el label legible del método de pago */
export const labelPago = (mp, billetera) => {
  if (mp === 'efectivo') return 'Efectivo';
  if (mp === 'transferencia') {
    const LABELS = {
      mercadopago:  'MercadoPago',
      banco_nacion: 'Banco Nación',
      cuenta_dni:   'Cuenta DNI',
      naranjax:     'Naranja X',
      uala:         'Ualá',
      otro:         'Transferencia',
    };
    return LABELS[billetera] || 'Transferencia';
  }
  return mp || '-';
};

// ── Datos de la cuenta bancaria principal de la app ───────────────────────
// ⚠️  Completar antes de salir a producción
export const PAYMENT_INFO = {
  cbu:     '0000000000000000000000', // CBU o CVU de la cuenta principal
  alias:   'PEDILO.CASARES',         // Alias de la cuenta
  titular: 'Nombre Apellido',        // Nombre del titular
  banco:   'MercadoPago',            // Banco o billetera donde está la cuenta
};

// ── Config billeteras disponibles ────────────────────────────────────────
export const BILLETERAS = [
  { id: 'mercadopago',  label: 'MercadoPago',  emoji: '💚', color: '#009EE3', desc: 'Link de pago seguro' },
  { id: 'banco_nacion', label: 'Banco Nación', emoji: '🏛️', color: '#003BA5', desc: 'CBU / QR' },
  { id: 'cuenta_dni',   label: 'Cuenta DNI',   emoji: '🪪', color: '#7B3FA0', desc: 'App Banco Provincia' },
  { id: 'naranjax',     label: 'Naranja X',    emoji: '🟠', color: '#FF6900', desc: 'CVU / alias' },
  { id: 'uala',         label: 'Ualá',         emoji: '🔵', color: '#1B2DDB', desc: 'CVU / alias' },
  { id: 'otro',         label: 'Otro banco',   emoji: '🏦', color: '#555555', desc: 'CBU / alias' },
];
export const WS_URL  = BASE_URL;

export const COLORS = {
  primary:    '#2D6CDF',
  primaryDark:'#1A4FA0',
  secondary:  '#FFA000',
  success:    '#43A047',
  warning:    '#FB8C00',
  error:      '#E53935',
  info:       '#1E88E5',
  white:      '#FFFFFF',
  black:      '#000000',
  gray:       '#9E9E9E',
  grayLight:  '#F5F5F5',
  grayMid:    '#E0E0E0',
  textPrimary:   '#212121',
  textSecondary: '#757575',
  background:    '#FAFAFA',
};

export const ESTADOS_PEDIDO = {
  programado: { label: 'Programado',   color: '#7C3AED' },
  pendiente:  { label: 'Pendiente',    color: '#FFA000' },
  preparando: { label: 'Preparando',   color: '#1E88E5' },
  listo:      { label: 'Listo',        color: '#7B1FA2' },
  en_entrega: { label: 'En camino',    color: '#00897B' },
  entregado:  { label: 'Entregado',    color: '#43A047' },
  cancelado:  { label: 'Cancelado',    color: '#757575' },
};

export const METODOS_PAGO = {
  efectivo:       { label: 'Efectivo',       icon: 'cash-outline' },
  transferencia:  { label: 'Transferencia',  icon: 'swap-horizontal-outline' },
};
