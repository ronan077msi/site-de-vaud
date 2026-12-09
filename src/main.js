import { trackRetargeting } from './consent.js';

const form = document.querySelector('#quote-form');
const steps = [...form.querySelectorAll('[data-step]')];
const back = document.querySelector('#quote-back');
const next = document.querySelector('#quote-next');
const count = document.querySelector('#step-count');
const progress = document.querySelector('#quote-progress');
const previewNote = document.querySelector('#preview-note');
const worksError = document.querySelector('#works-error');
const submitError = document.querySelector('#quote-error');
const result = document.querySelector('#quote-result');
const resultTitle = document.querySelector('#result-title');
const summary = result.querySelector('.quote-summary');
const endpoint = import.meta.env.VITE_QUOTE_ENDPOINT?.trim();
const submitLabel = endpoint ? 'Recevoir mes devis gratuits' : 'Voir mon récapitulatif';
let currentStep = 0;
let submitting = false;

function showStep(index, moveFocus = true) {
  currentStep = index;
  steps.forEach((step, position) => {
    step.hidden = position !== index;
  });
  const isLast = index === steps.length - 1;
  count.textContent = `Étape ${index + 1} sur ${steps.length}`;
  progress.value = index + 1;
  back.hidden = index === 0;
  next.textContent = isLast ? submitLabel : 'Continuer';
  previewNote.hidden = Boolean(endpoint) || !isLast;
  worksError.hidden = true;
  submitError.hidden = true;
  if (moveFocus) steps[index].querySelector('legend').focus();
}

function validateStep(step) {
  const workOptions = [...step.querySelectorAll('[name="work"]')];
  if (workOptions.length && !workOptions.some(option => option.checked)) {
    worksError.hidden = false;
    workOptions[0].focus();
    return false;
  }

  for (const input of step.querySelectorAll('input')) {
    if (input.name === 'phone' && input.value) {
      const digits = input.value.replace(/\D/g, '');
      const valid = /^\+?[\d\s().-]+$/.test(input.value) && digits.length >= 9 && digits.length <= 15;
      input.setCustomValidity(valid ? '' : 'Saisissez un numéro de téléphone valide.');
    } else if (input.required && input.type === 'text' && input.value && !input.value.trim()) {
      input.setCustomValidity('Veuillez remplir ce champ.');
    }
    if (!input.reportValidity()) return false;
  }
  return true;
}

function showResult(data) {
  document.querySelector('#result-label').textContent = endpoint ? 'Demande envoyée' : 'Aperçu de la demande';
  resultTitle.textContent = endpoint ? 'Merci, votre demande est envoyée' : 'Votre demande est prête';
  document.querySelector('#result-message').textContent = endpoint
    ? 'Jusqu’à 3 peintres de votre région vous contacteront, en général sous 48 heures.'
    : 'Cet aperçu reste dans votre navigateur. Aucune demande n’a été envoyée.';

  const rows = [
    ['Bien', `${data.property} · ${data.location} · ${data.surface}`],
    ['Travaux', data.work.join(', ')],
    ['Adresse', `${data.street}, ${data.postcode} ${data.city}`],
    ['Délai', data.timing],
  ];
  summary.replaceChildren();
  for (const [label, value] of rows) {
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    summary.append(term, description);
  }
  form.reset();
  form.hidden = true;
  result.hidden = false;
  resultTitle.focus();
}

back.addEventListener('click', () => showStep(currentStep - 1));
form.addEventListener('input', event => {
  event.target.setCustomValidity('');
  if (event.target.name === 'work') worksError.hidden = true;
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting || !validateStep(steps[currentStep])) return;
  if (currentStep < steps.length - 1) {
    if (currentStep === 0) trackRetargeting('QuoteStart');
    showStep(currentStep + 1);
    return;
  }

  const fields = new FormData(form);
  const data = Object.fromEntries([...fields].map(([key, value]) => [key, value.trim()]));
  data.work = fields.getAll('work');
  data.consent = fields.has('consent');

  if (!endpoint) {
    showResult(data);
    return;
  }

  submitting = true;
  steps[currentStep].disabled = true;
  next.disabled = true;
  back.disabled = true;
  next.textContent = 'Envoi en cours…';
  form.setAttribute('aria-busy', 'true');
  submitError.hidden = true;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    trackRetargeting('Lead');
    showResult(data);
  } catch {
    submitError.textContent = 'L’envoi n’a pas été confirmé. Vos réponses sont conservées sur cette page.';
    submitError.hidden = false;
  } finally {
    submitting = false;
    steps[currentStep].disabled = false;
    next.disabled = false;
    back.disabled = false;
    next.textContent = submitLabel;
    form.removeAttribute('aria-busy');
  }
});

document.querySelector('#quote-reset').addEventListener('click', () => {
  result.hidden = true;
  summary.replaceChildren();
  form.hidden = false;
  showStep(0);
});

const dialog = document.querySelector('#site-dialog');
const dialogTitle = document.querySelector('#dialog-title');
const dialogCopy = document.querySelector('#dialog-copy');

function openDialog(id) {
  const template = document.getElementById(id);
  if (!(template instanceof HTMLTemplateElement)) return false;
  dialogTitle.textContent = template.content.querySelector('h2').textContent;
  dialogCopy.textContent = template.content.querySelector('p').textContent;
  if (!dialog.open) dialog.showModal();
  dialogTitle.focus();
  return true;
}

for (const link of document.querySelectorAll('[data-dialog]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (openDialog(link.dataset.dialog)) event.preventDefault();
  });
}

window.addEventListener('hashchange', () => openDialog(location.hash.slice(1)));
openDialog(location.hash.slice(1));
showStep(0, false);
form.hidden = false;

const siteHeader = document.querySelector('.site-header');
const navigation = document.querySelector('#site-nav');
const menuToggle = siteHeader.querySelector('.menu-toggle');
const wideNavigation = matchMedia('(min-width: 992px)');

function setMenuOpen(open) {
  siteHeader.toggleAttribute('data-menu-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
}

menuToggle.addEventListener('click', () => {
  const open = !siteHeader.hasAttribute('data-menu-open');
  setMenuOpen(open);
  if (open) navigation.querySelector('a').focus({ preventScroll: true });
});

siteHeader.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href^="#"]');
  if (!link || !siteHeader.hasAttribute('data-menu-open')) return;
  if (navigation.contains(link)) {
    const destination = document.getElementById(link.hash.slice(1));
    if (destination) {
      destination.tabIndex = -1;
      destination.focus({ preventScroll: true });
    }
  }
  setMenuOpen(false);
});

siteHeader.addEventListener('focusout', event => {
  if (event.relatedTarget && !siteHeader.contains(event.relatedTarget)) setMenuOpen(false);
});

document.addEventListener('click', event => {
  if (siteHeader.hasAttribute('data-menu-open') && !siteHeader.contains(event.target)) {
    setMenuOpen(false);
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !siteHeader.hasAttribute('data-menu-open')) return;
  setMenuOpen(false);
  menuToggle.focus({ preventScroll: true });
});

wideNavigation.addEventListener('change', event => {
  setMenuOpen(false);
  if (!event.matches && navigation.contains(document.activeElement)) {
    menuToggle.focus({ preventScroll: true });
  }
});

menuToggle.hidden = false;
siteHeader.setAttribute('data-menu-ready', '');

if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-revealed');
      revealObserver.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -36px', threshold: 0.15 });

  const viewportHeight = document.documentElement.clientHeight;
  for (const element of document.querySelectorAll('[data-reveal]')) {
    if (element.getBoundingClientRect().top >= viewportHeight) revealObserver.observe(element);
  }
}
