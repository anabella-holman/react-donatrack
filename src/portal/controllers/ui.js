import { api } from '../models/api.js';
import { errorMessage, escapeHtml } from '../models/formatters.js';
import { renderGoogleButton } from '../models/google.js';
import { clearSession } from '../models/session.js';

export { errorMessage, escapeHtml };

export function setButtonLoading(button, loading, loadingText) {
  if (!button) return;
  if (loading) {
    if (loadingText !== undefined && button.dataset.idleLabel === undefined) {
      button.dataset.idleLabel = button.textContent;
    }
    if (loadingText !== undefined) {
      button.textContent = loadingText;
    }
    button.classList.add('is-loading');
    button.setAttribute('aria-busy', 'true');
    button.disabled = true;
  } else {
    if (button.dataset.idleLabel !== undefined) {
      button.textContent = button.dataset.idleLabel;
      delete button.dataset.idleLabel;
    }
    button.classList.remove('is-loading');
    button.removeAttribute('aria-busy');
    button.disabled = false;
  }
}

export function bindDashboardShell({ navSelector = '#dashboard-nav', loginUrl = '/portal/login.html', onRefresh } = {}) {
  const toggle = document.querySelector('.menu-toggle');
  const nav = document.querySelector(navSelector);
  toggle?.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    nav?.classList.toggle('is-open', open);
  });

  document.querySelector('[data-logout]')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    setButtonLoading(button, true);
    try {
      await api.post('/api/auth/logout');
    } catch {
      /* Se limpia la sesión local incluso si el servidor no responde. */
    }
    clearSession();
    location.assign(loginUrl);
  });

  if (onRefresh) {
    document.querySelector('[data-refresh]')?.addEventListener('click', onRefresh);
  }
}

export function bindOptionGroup(buttons, { attribute, valueKey, onSelect }) {
  const select = (index, focus = false) => {
    const chosen = buttons[index];
    if (!chosen) return;
    buttons.forEach((button, idx) => {
      const active = idx === index;
      button.setAttribute(attribute, String(active));
      button.tabIndex = active ? 0 : -1;
    });
    if (focus) chosen.focus();
    onSelect(chosen.dataset[valueKey], chosen);
  };

  buttons.forEach((button, index) => {
    button.addEventListener('click', () => select(index));
    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % buttons.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + buttons.length) % buttons.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = buttons.length - 1;
      select(nextIndex, true);
    });
  });

  return { select };
}

export function bindTwoStepWizard({
  form,
  step1,
  step2,
  step1Error,
  step2Error,
  continueButton,
  backButton,
  submitButton,
  googleTarget,
  invalidEmailMessage = 'Ingresá un correo electrónico válido.',
  validateStep1Extra,
  onSubmitPassword,
  onSubmitGoogle,
}) {
  const showError = (target, text) => {
    target.textContent = typeof text === 'string' ? text : 'No se pudo completar el registro. Revisá los datos.';
    target.hidden = false;
  };

  const setBusy = (busy) => {
    setButtonLoading(submitButton, busy, 'Creando cuenta…');
  };

  const setStep = (step) => {
    const isStep2 = step === 2;
    step1.hidden = isStep2;
    step2.hidden = !isStep2;
    step1Error.hidden = true;
    step2Error.hidden = true;

    document.querySelectorAll('[data-step-indicator]').forEach((item) => {
      const num = Number(item.dataset.stepIndicator);
      if (num === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.classList.toggle('is-complete', num < step);
    });

    if (isStep2) {
      renderGoogleButton(googleTarget, {
        buttonText: 'continue_with',
        onCredential: async (token) => {
          step2Error.hidden = true;
          try {
            await onSubmitGoogle(token);
          } catch (error) {
            showError(step2Error, errorMessage(error, 'No se pudo crear la cuenta con Google. Revisá los datos.'));
          }
        },
        onError: (error) => showError(step2Error, error.message),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const validateStep1 = () => {
    const fields = [...step1.querySelectorAll('input, select')].filter((el) => !el.closest('[hidden]'));
    for (const field of fields) {
      if (!field.checkValidity()) {
        field.reportValidity();
        return false;
      }
    }
    const extraError = validateStep1Extra?.() || '';
    if (extraError) {
      showError(step1Error, extraError);
      return false;
    }
    return true;
  };

  continueButton.addEventListener('click', () => {
    step1Error.hidden = true;
    if (!validateStep1()) return;
    setStep(2);
  });

  backButton.addEventListener('click', () => setStep(1));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (step2.hidden) {
      continueButton.click();
      return;
    }
    step2Error.hidden = true;
    const emailInput = form.elements.email;
    const password = form.elements.password.value;
    const confirmation = form.elements.confirmacion.value;

    if (!emailInput.value.trim() || !emailInput.checkValidity()) {
      showError(step2Error, invalidEmailMessage);
      emailInput.focus();
      return;
    }
    if (!password || password.length < 8 || password !== confirmation) {
      showError(step2Error, 'La contraseña debe tener al menos 8 caracteres y coincidir con la confirmación.');
      form.elements.password.focus();
      return;
    }

    setBusy(true);
    try {
      await onSubmitPassword({ email: emailInput.value.trim(), password });
    } catch (error) {
      showError(step2Error, errorMessage(error, 'No se pudo crear la cuenta. Revisá los datos.'));
      setBusy(false);
    }
  });

  return { setStep };
}
