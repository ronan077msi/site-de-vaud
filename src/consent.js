const configuredPixel = import.meta.env.VITE_META_PIXEL_ID?.trim() ?? '';
const pixelId = /^\d+$/.test(configuredPixel) ? configuredPixel : '';
const cookieName = 'vaud_cookie_preferences';
const preferencePrefix = `v1-${pixelId}-`;
const cookiePath = import.meta.env.BASE_URL;
const secure = location.protocol === 'https:' ? '; Secure' : '';
const banner = document.querySelector('#cookie-banner');
const heading = document.querySelector('#cookie-title');
const preferencesButton = document.querySelector('#cookie-preferences');
const status = document.querySelector('#cookie-status');

let preference = readPreference();
let sdkScript;
let sdkReady = false;
let pixelInitialized = false;
let pageTracked = false;
let quoteStarted = false;
let returnFocus;
const pendingEvents = [];

function readPreference() {
  const cookie = document.cookie.split('; ').find(entry => entry.startsWith(`${cookieName}=`));
  const value = cookie?.slice(cookieName.length + 1);
  if (value === `${preferencePrefix}accepted`) return 'accepted';
  if (value === `${preferencePrefix}rejected`) return 'rejected';
  return null;
}

function removeMetaCookies() {
  for (const name of ['_fbp', '_fbc']) {
    for (const path of new Set(['/', cookiePath])) {
      const expiration = `${name}=; Max-Age=0; Path=${path}; SameSite=Lax${secure}`;
      document.cookie = expiration;
      if (location.hostname.includes('.')) {
        document.cookie = `${expiration}; Domain=${location.hostname}`;
      }
    }
  }
}

function sendPixel(...command) {
  try {
    window.fbq(...command);
    return true;
  } catch {
    // A blocked or faulty advertising tag must never interrupt a request.
    return false;
  }
}

function flushEvents() {
  if (!sdkReady || preference !== 'accepted') return;
  if (!pixelInitialized) {
    pixelInitialized = sendPixel('consent', 'grant')
      && sendPixel('set', 'autoConfig', false, pixelId)
      && sendPixel('init', pixelId);
    if (!pixelInitialized) return;
  }

  if (!pageTracked) {
    pageTracked = sendPixel('trackSingle', pixelId, 'PageView');
  }

  for (const event of pendingEvents.splice(0)) {
    const command = event === 'QuoteStart' ? 'trackSingleCustom' : 'trackSingle';
    sendPixel(command, pixelId, event);
  }
}

function enablePixel() {
  if (!pixelId || preference !== 'accepted') return;

  if (sdkReady) {
    if (pixelInitialized) sendPixel('consent', 'grant');
    flushEvents();
    return;
  }

  if (sdkScript) return;

  // Create the Meta command stub without queuing init or events during loading.
  if (!window.fbq) {
    const fbq = function (...args) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    };
    Object.assign(fbq, { queue: [], push: fbq, loaded: true, version: '2.0' });
    window.fbq = window._fbq = fbq;
  }

  sdkScript = document.createElement('script');
  sdkScript.async = true;
  sdkScript.src = 'https://connect.facebook.net/en_US/fbevents.js';
  sdkScript.addEventListener('load', () => {
    sdkReady = true;
    flushEvents();
  }, { once: true });
  sdkScript.addEventListener('error', () => {
    sdkScript.remove();
    sdkScript = undefined;
    pendingEvents.length = 0;
    if (!pixelInitialized) quoteStarted = false;
  }, { once: true });
  document.head.append(sdkScript);
}

export function trackRetargeting(event) {
  if (!pixelId || preference !== 'accepted') return;
  if (event === 'QuoteStart') {
    if (quoteStarted) return;
    quoteStarted = true;
  }

  pendingEvents.push(event);
  if (sdkReady) flushEvents();
  else enablePixel();
}

function closeBanner() {
  const focusWasInside = banner.contains(document.activeElement);
  banner.hidden = true;
  preferencesButton.setAttribute('aria-expanded', 'false');
  if (returnFocus || focusWasInside) {
    (returnFocus || document.querySelector('main')).focus({ preventScroll: true });
  }
  returnFocus = undefined;
}

function savePreference(next) {
  const wasAccepted = preference === 'accepted';
  preference = next;
  document.cookie = `${cookieName}=${preferencePrefix}${next}; Max-Age=15552000; Path=${cookiePath}; SameSite=Lax${secure}`;

  if (next === 'accepted') {
    enablePixel();
  } else {
    if (pendingEvents.includes('QuoteStart')) quoteStarted = false;
    pendingEvents.length = 0;
    if (pixelInitialized) sendPixel('consent', 'revoke');
    if (wasAccepted) removeMetaCookies();
  }

  closeBanner();
}

function showBanner(moveFocus = false) {
  status.hidden = !pixelId || !preference;
  status.textContent = preference === 'accepted'
    ? 'Choix actuel : reciblage accepté.'
    : 'Choix actuel : reciblage refusé.';
  banner.hidden = false;
  preferencesButton.setAttribute('aria-expanded', 'true');
  if (moveFocus) heading.focus({ preventScroll: true });
}

document.querySelector('#cookie-description').hidden = !pixelId;
document.querySelector('#cookie-inactive').hidden = Boolean(pixelId);
document.querySelector('#cookie-actions').hidden = !pixelId;
document.querySelector('#cookie-close').hidden = Boolean(pixelId);
preferencesButton.setAttribute('aria-expanded', 'false');
preferencesButton.hidden = false;

preferencesButton.addEventListener('click', () => {
  returnFocus = preferencesButton;
  showBanner(true);
});
document.querySelector('#cookie-reject').addEventListener('click', () => savePreference('rejected'));
document.querySelector('#cookie-accept').addEventListener('click', () => savePreference('accepted'));
document.querySelector('#cookie-close').addEventListener('click', closeBanner);

if (pixelId && !preference) showBanner();
if (preference === 'accepted') enablePixel();
