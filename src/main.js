import { trackRetargeting } from './consent.js';
import copy from './messages.js';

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
const review = document.querySelector('#quote-review-summary');
const endpoint = import.meta.env.VITE_QUOTE_ENDPOINT?.trim();
const submitLabel = endpoint ? copy.submit : copy.preview;
let currentStep = 0;
let submitting = false;

function showStep(index, moveFocus = true) {
  currentStep = index;
  steps.forEach((step, position) => {
    step.hidden = position !== index;
  });
  const isLast = index === steps.length - 1;
  count.textContent = copy.step(index + 1, steps.length);
  progress.value = index + 1;
  back.hidden = index === 0;
  next.textContent = isLast ? submitLabel : copy.next[index];
  if (isLast) renderSummary(review);
  previewNote.hidden = Boolean(endpoint);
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
    input.setCustomValidity('');
    if (input.name === 'phone' && input.value) {
      const digits = input.value.replace(/\D/g, '');
      const valid = /^\+?[\d\s().-]+$/.test(input.value) && digits.length >= 9 && digits.length <= 15;
      if (!valid) input.setCustomValidity(copy.phone);
    } else if (input.required && input.type === 'text' && input.value && !input.value.trim()) {
      input.setCustomValidity(copy.required);
    } else if (input.validity.valueMissing) {
      const isChoice = input.type === 'radio' || input.type === 'checkbox';
      input.setCustomValidity(isChoice ? copy.selection : copy.required);
    } else if (input.validity.typeMismatch) {
      input.setCustomValidity(copy.email);
    } else if (input.validity.patternMismatch && input.name === 'postcode') {
      input.setCustomValidity(copy.postcode);
    }
    if (!input.reportValidity()) return false;
  }
  return true;
}

function renderSummary(target) {
  const choiceLabels = name => Array.from(
    form.querySelectorAll(`[name="${name}"]:checked + span`),
    label => label.textContent,
  ).join(', ');
  const street = form.elements.street.value.trim();
  const postcode = form.elements.postcode.value.trim();
  const city = form.elements.city.value.trim();
  const rows = [
    [copy.summary.property, ['property', 'location', 'surface'].map(choiceLabels).join(' · ')],
    [copy.summary.work, choiceLabels('work')],
    [copy.summary.address, [street, `${postcode} ${city}`].filter(Boolean).join(', ')],
    [copy.summary.timing, choiceLabels('timing')],
  ];
  target.replaceChildren();
  for (const [label, value] of rows) {
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    target.append(term, description);
  }
}

function showResult() {
  document.querySelector('#result-label').textContent = endpoint ? copy.sentLabel : copy.previewLabel;
  resultTitle.textContent = endpoint ? copy.sentTitle : copy.previewTitle;
  document.querySelector('#result-message').textContent = endpoint ? copy.sentMessage : copy.previewMessage;
  renderSummary(summary);
  review.replaceChildren();
  review.parentElement.open = false;
  form.reset();
  form.hidden = true;
  result.hidden = false;
  resultTitle.focus();
}

back.addEventListener('click', () => showStep(currentStep - 1));
document.querySelector('#quote-edit').addEventListener('click', () => showStep(0));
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
    showResult();
    return;
  }

  submitting = true;
  steps[currentStep].disabled = true;
  next.disabled = true;
  back.disabled = true;
  next.textContent = copy.sending;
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
    showResult();
  } catch {
    submitError.textContent = copy.submitError;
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
  dialogCopy.textContent = Array.from(template.content.querySelectorAll('p'), paragraph => paragraph.textContent).join('\n\n');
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
const languageSwitcher = siteHeader.querySelector('.language-switcher');
const languageButton = languageSwitcher.querySelector('summary');
const languageLinks = languageSwitcher.querySelectorAll('[data-language]');
const wideNavigation = matchMedia('(min-width: 992px)');

function setMenuOpen(open) {
  siteHeader.toggleAttribute('data-menu-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
}

menuToggle.addEventListener('click', () => {
  const open = !siteHeader.hasAttribute('data-menu-open');
  if (open) languageSwitcher.open = false;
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
  if (!languageSwitcher.contains(event.target)) languageSwitcher.open = false;
  if (siteHeader.hasAttribute('data-menu-open') && !siteHeader.contains(event.target)) {
    setMenuOpen(false);
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (languageSwitcher.open) {
    languageSwitcher.open = false;
    languageButton.focus({ preventScroll: true });
    return;
  }
  if (!siteHeader.hasAttribute('data-menu-open')) return;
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

languageSwitcher.addEventListener('toggle', () => {
  if (languageSwitcher.open) setMenuOpen(false);
});

languageSwitcher.addEventListener('focusout', event => {
  if (event.relatedTarget && !languageSwitcher.contains(event.relatedTarget)) languageSwitcher.open = false;
});

function updateLanguageLinks() {
  const hash = document.getElementById(location.hash.slice(1)) ? location.hash : '';
  for (const link of languageLinks) link.hash = hash;
}

languageSwitcher.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (!event.target.closest('[aria-current="page"]')) return;
  event.preventDefault();
  languageSwitcher.open = false;
  languageButton.focus({ preventScroll: true });
});

window.addEventListener('hashchange', updateLanguageLinks);
updateLanguageLinks();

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
