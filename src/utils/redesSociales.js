export const CAMPOS_REDES = ['instagram', 'facebook', 'whatsapp', 'tiktok', 'web'];

export const parseRedes = (redes) => {
  if (!redes) return {};
  if (typeof redes === 'string') {
    try {
      const parsed = JSON.parse(redes);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof redes === 'object' ? redes : {};
};

const limpiar = (v) => (typeof v === 'string' ? v.trim() : '');

const asegurarHttp = (valor) => {
  if (!valor) return '';
  if (/^https?:\/\//i.test(valor)) return valor;
  return `https://${valor}`;
};

const construirUrlSocial = (tipo, valor) => {
  const v = limpiar(valor);
  if (!v) return '';
  if (tipo === 'instagram') {
    if (/^https?:\/\//i.test(v)) return v;
    return `https://instagram.com/${v.replace(/^@/, '')}`;
  }
  if (tipo === 'facebook') {
    if (/^https?:\/\//i.test(v)) return v;
    return `https://facebook.com/${v.replace(/^@/, '')}`;
  }
  if (tipo === 'tiktok') {
    if (/^https?:\/\//i.test(v)) return v;
    return `https://tiktok.com/@${v.replace(/^@/, '')}`;
  }
  if (tipo === 'web') return asegurarHttp(v);
  if (tipo === 'whatsapp') {
    if (/^https?:\/\//i.test(v)) return v;
    let digits = v.replace(/\D/g, '');
    if (!digits) return '';
    // Si es un número local argentino de 10 dígitos, agregamos código país.
    if (digits.length === 10) digits = `549${digits}`;
    return `https://wa.me/${digits}`;
  }
  return v;
};

export const obtenerLinksRedes = (redes, opciones = {}) => {
  const obj = parseRedes(redes);
  const { whatsappMensaje } = opciones;
  const links = [];

  const instagram = limpiar(obj.instagram);
  if (instagram) {
    links.push({
      key: 'instagram',
      label: 'Instagram',
      url: construirUrlSocial('instagram', instagram),
    });
  }

  const facebook = limpiar(obj.facebook);
  if (facebook) {
    links.push({
      key: 'facebook',
      label: 'Facebook',
      url: construirUrlSocial('facebook', facebook),
    });
  }

  const whatsapp = limpiar(obj.whatsapp);
  if (whatsapp) {
    let url = construirUrlSocial('whatsapp', whatsapp);
    if (url && whatsappMensaje) {
      url += `?text=${encodeURIComponent(whatsappMensaje)}`;
    }
    links.push({ key: 'whatsapp', label: 'WhatsApp', url });
  }

  const tiktok = limpiar(obj.tiktok);
  if (tiktok) {
    links.push({
      key: 'tiktok',
      label: 'TikTok',
      url: construirUrlSocial('tiktok', tiktok),
    });
  }

  const web = limpiar(obj.web);
  if (web) {
    links.push({
      key: 'web',
      label: 'Sitio web',
      url: construirUrlSocial('web', web),
    });
  }

  return links.filter((l) => l.url);
};
