import { readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { parse, serialize } from 'parse5';
import { defineConfig, loadEnv } from 'vite';
import translations from './src/page-translations.js';

const languages = {
  fr: { path: '', html: 'fr-CH', og: 'fr_CH' },
  en: { path: 'en/', html: 'en', og: 'en_GB' },
  de: { path: 'de/', html: 'de-CH', og: 'de_CH' },
};
const languageEntries = Object.keys(languages);
const publicUrl = new URL('https://ronan077msi.github.io/site-de-vaud/');
const template = new URL('./index.html', import.meta.url);
let isBuild = false;
let whatsappUrl;

function getWhatsAppUrl(value) {
  const link = value?.trim() ?? '';
  const number = link.replace(/[\s().-]/g, '').replace(/^\+/, '');
  const isPhone = phone => /^[1-9]\d{6,14}$/.test(phone ?? '');
  if (isPhone(number)) return `https://wa.me/${number}`;

  const url = URL.parse(link);
  if (url?.protocol !== 'https:' || url.username || url.password || url.port) return;
  if (url.hostname === 'wa.me' && /^\/(?:[1-9]\d{6,14}|message\/[A-Za-z0-9_-]+)\/?$/.test(url.pathname)) return url.href;
  if (url.hostname === 'api.whatsapp.com' && url.pathname === '/send' && isPhone(url.searchParams.get('phone'))) return url.href;
}
const sharedText = new Set([
  'Devis Peinture Vaud', '© Devis Peinture Vaud', 'FAQ',
  'Avenue de la Gare 10', '1003', 'Lausanne', '+41 79 000 00 00',
  'Morges', 'Yverdon-les-Bains', 'Broye', 'Gros-de-Vaud', 'Lavaux',
  'Français', 'English', 'Deutsch', 'FR',
]);

function translate(value, locale) {
  const text = value.trim();
  if (locale === 'fr' || !text || /^\d+$/.test(text) || sharedText.has(text)) return value;

  const translation = translations[text]?.[locale === 'en' ? 0 : 1];
  if (!translation) throw new Error(`Missing ${locale} translation for: ${text}`);
  return value.replace(text, () => translation);
}

function localizeNode(node, locale) {
  const attrs = node.attrs ?? [];
  const getAttr = name => attrs.find(attr => attr.name === name);
  const translatedLink = getAttr('data-language')?.value;

  if (node.tagName === 'html') getAttr('lang').value = languages[locale].html;
  if (getAttr('id')?.value === 'whatsapp-contact' && whatsappUrl) {
    node.attrs = attrs.filter(attr => attr.name !== 'hidden');
    node.attrs.push({ name: 'href', value: whatsappUrl });
  }
  if (getAttr('property')?.value === 'og:locale') getAttr('content').value = languages[locale].og;
  if (translatedLink) {
    node.attrs = attrs.filter(attr => attr.name !== 'aria-current');
    if (translatedLink === locale) node.attrs.push({ name: 'aria-current', value: 'page' });
  }
  if (getAttr('id')?.value === 'current-language') node.childNodes[0].value = locale.toUpperCase();

  if (node.tagName === 'script') {
    if (getAttr('type')?.value === 'application/ld+json') {
      const textNode = node.childNodes[0];
      const structured = JSON.parse(textNode.value);
      structured.serviceType = translate(structured.serviceType, locale);
      structured.areaServed.name = translate(structured.areaServed.name, locale);
      structured.areaServed.containedInPlace.name = translate(structured.areaServed.containedInPlace.name, locale);
      structured.description = translate(structured.description, locale);
      textNode.value = JSON.stringify(structured);
    }
    return;
  }

  const localizedMeta = getAttr('name')?.value === 'description'
    || ['og:title', 'og:description'].includes(getAttr('property')?.value);
  for (const attr of attrs) {
    if (attr.name === 'aria-label' || attr.name === 'placeholder' || (localizedMeta && attr.name === 'content')) {
      attr.value = translate(attr.value, locale);
    }
  }

  if (node.nodeName === '#text') {
    node.value = translate(node.value, locale);
    return;
  }

  if (getAttr('id')?.value !== 'current-language') {
    for (const child of node.content?.childNodes ?? node.childNodes ?? []) localizeNode(child, locale);
  }
}

export default defineConfig({
  build: {
    rolldownOptions: {
      input: Object.fromEntries(languageEntries.map(locale => [
        locale, resolve(import.meta.dirname, languages[locale].path, 'index.html'),
      ])),
    },
  },
  plugins: [{
    name: 'localized-pages',
    configResolved(config) {
      isBuild = config.command === 'build';
      whatsappUrl = getWhatsAppUrl(loadEnv(config.mode, config.envDir, 'VITE_').VITE_WHATSAPP_URL);
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        const directory = basename(dirname(context.filename));
        const locale = directory === 'en' || directory === 'de' ? directory : 'fr';
        const source = locale === 'fr' ? html : readFileSync(template, 'utf8');
        const document = parse(source, { scriptingEnabled: false });
        localizeNode(document, locale);

        const tags = [];
        if (isBuild) {
          const href = new URL(languages[locale].path, publicUrl).href;
          const alternates = languageEntries.map(language => ({
            hreflang: languages[language].html,
            href: new URL(languages[language].path, publicUrl).href,
          }));
          tags.push(
            { tag: 'link', attrs: { rel: 'canonical', href }, injectTo: 'head' },
            ...[...alternates, { hreflang: 'x-default', href: publicUrl.href }].map(alternate => ({
              tag: 'link', attrs: { rel: 'alternate', ...alternate }, injectTo: 'head',
            })),
          );
        }

        return { html: serialize(document, { scriptingEnabled: false }), tags };
      },
    },
  }],
});
