const REQUIRED_HUMAN_FIELDS = ['nombre', 'apellido', 'documento', 'edad'];
const REQUIRED_LEGAL_FIELDS = ['razonSocial', 'cuit', 'rubro'];

export function bindDonorFormControls(form, { onTypeChange } = {}) {
  const typeInput = form.querySelector('[data-donor-type-input]');
  const tabs = [...form.querySelectorAll('[role="tab"][data-donor-type]')];
  const groups = [...form.querySelectorAll('[data-kind]')];
  const genderSelect = form.querySelector('[data-gender-select]');
  const genderOtherField = form.querySelector('[data-gender-other]');
  const genderOtherInput = genderOtherField?.querySelector('input');

  const syncGender = () => {
    const isHuman = (typeInput?.value || 'humano') === 'humano';
    const isOther = isHuman && genderSelect?.value === 'OTRO';
    if (genderOtherField) genderOtherField.hidden = !isOther;
    if (genderOtherInput) genderOtherInput.required = isOther;
  };

  const selectType = (nextType, { focusTab = false } = {}) => {
    if (typeInput) typeInput.value = nextType;
    tabs.forEach((tab) => {
      const active = tab.dataset.donorType === nextType;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focusTab) tab.focus();
    });

    const requiredNames = nextType === 'humano' ? REQUIRED_HUMAN_FIELDS : REQUIRED_LEGAL_FIELDS;
    groups.forEach((group) => {
      const active = group.dataset.kind === nextType;
      group.hidden = !active;
      group.querySelectorAll('input, select').forEach((control) => {
        if (control.name === 'generoOtro') return;
        control.required = active && requiredNames.includes(control.name);
      });
    });

    syncGender();
    onTypeChange?.(nextType);
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectType(tab.dataset.donorType));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = tabs.length - 1;
      selectType(tabs[nextIndex].dataset.donorType, { focusTab: true });
    });
  });

  genderSelect?.addEventListener('change', syncGender);
  selectType(typeInput?.value || 'humano');

  return {
    getType: () => typeInput?.value || 'humano',
    selectType,
  };
}

export function validateDonorExtraFields(form, tipo) {
  const values = new FormData(form);
  const phone = String(values.get('telefono') || '').trim();
  const canal = String(values.get('canal') || 'EMAIL');
  if (canal !== 'EMAIL' && !phone) {
    return 'Ingresá un teléfono para usar WhatsApp o mensajes de texto como canal preferido.';
  }
  const representative = ['representanteNombre', 'representanteApellido', 'representanteDocumento']
    .map((name) => String(values.get(name) || '').trim());
  if (tipo === 'juridico' && representative.some(Boolean) && (representative.some((part) => !part) || !/^\d+$/.test(representative[2]))) {
    return 'Completá el nombre, apellido y documento numérico de la persona representante.';
  }
  return '';
}

export function buildDonorPayload(form, tipo, emailOverride = '') {
  const values = new FormData(form);
  const email = (emailOverride || String(values.get('email') || '')).trim();
  const phone = String(values.get('telefono') || '').trim();
  const preferred = String(values.get('canal') || 'EMAIL');
  const contacts = email ? [{ medio: 'EMAIL', valor: email }] : [];
  if (phone) contacts.push({ medio: preferred === 'WHATSAPP' ? 'WHATSAPP' : 'SMS', valor: phone });

  const datos = {
    mediosDeContacto: contacts,
    medioPredeterminado: { medio: preferred, valor: preferred === 'EMAIL' ? email : phone },
  };

  if (tipo === 'humano') {
    const selectedGender = String(values.get('genero') || '').trim();
    const resolvedGender = selectedGender === 'OTRO'
      ? String(values.get('generoOtro') || '').trim()
      : selectedGender;
    Object.assign(datos, {
      nombre: String(values.get('nombre') || '').trim(),
      apellido: String(values.get('apellido') || '').trim(),
      nroDocumento: String(values.get('documento') || '').trim(),
      edad: Number(values.get('edad')),
      genero: resolvedGender || undefined,
    });
  } else {
    const repName = String(values.get('representanteNombre') || '').trim();
    Object.assign(datos, {
      razonSocial: String(values.get('razonSocial') || '').trim(),
      cuit: String(values.get('cuit') || '').trim(),
      rubro: String(values.get('rubro') || '').trim(),
      tipo: String(values.get('organizacion') || 'EMPRESA'),
      representantes: repName ? [{
        nombre: repName,
        apellido: String(values.get('representanteApellido') || '').trim(),
        nroDocumento: Number(values.get('representanteDocumento')),
      }] : [],
    });
  }

  const street = String(values.get('calle') || '').trim();
  const alturaRaw = String(values.get('altura') || '').trim();
  const ciudad = String(values.get('ciudad') || '').trim();
  const provincia = String(values.get('provincia') || '').trim();
  const pais = String(values.get('pais') || '').trim();
  if (street || alturaRaw || ciudad || provincia || pais) {
    datos.direccion = {
      calle: street,
      calle1: street,
      altura: Number(alturaRaw) || 0,
      sinAltura: !alturaRaw,
      ciudadNombre: ciudad,
      provinciaNombre: provincia,
      paisNombre: pais,
    };
  }

  return datos;
}
