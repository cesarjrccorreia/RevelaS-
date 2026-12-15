const $ = (selector) => document.querySelector(selector);
const landing = $('#landing');
const createSection = $('#create-section');
const saveOrganizerSection = $('#save-organizer-section');
const organizer = $('#organizer');
const resultSection = $('#result-section');
const invitationSection = $('#invitation-section');
const notice = $('#notice');
let organizerToken = null;
let invitationToken = null;
let drawing = null;
let busy = false;

function message(text, isError = false) {
  notice.textContent = text;
  notice.classList.toggle('error', isError);
  notice.hidden = !text;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    cache: 'no-store'
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Não foi possível ler a resposta do servidor.');
  }
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
  return data;
}

function drawingUrl(suffix = '') {
  return `/api/drawings/${encodeURIComponent(organizerToken)}${suffix}`;
}

function linkFor(kind, token) {
  return `${location.origin}${location.pathname}#${kind}=${encodeURIComponent(token)}`;
}

async function copyLink(link) {
  try {
    if (!navigator.clipboard) throw new Error('Área de transferência indisponível.');
    await navigator.clipboard.writeText(link);
    message('Link copiado!');
  } catch {
    window.prompt('Copie o link abaixo e guarde-o em segurança:', link);
  }
}

function run(action) {
  if (busy) return;
  busy = true;
  document.querySelectorAll('button').forEach((button) => { button.disabled = true; });
  message('');
  Promise.resolve().then(action).catch((error) => message(error.message, true)).finally(() => {
    busy = false;
    document.querySelectorAll('button').forEach((button) => { button.disabled = false; });
    updateControls();
  });
}

function updateControls() {
  if (!drawing) return;
  const locked = Boolean(drawing.drawnAt);
  $('#participant-form').querySelectorAll('input, button').forEach((element) => { element.disabled = locked || busy; });
  $('#settings-form').querySelectorAll('input, textarea, button').forEach((element) => { element.disabled = locked || busy; });
  $('#draw-button').disabled = locked || drawing.participants.length < 3 || busy;
  $('#draw-button').textContent = locked ? 'Sorteio realizado ✓' : 'Realizar sorteio ✦';
}

function phoneForWhatsApp(contact) {
  if (!/^\+?[\d\s().-]+$/.test(contact)) return null;
  let digits = contact.replace(/\D/g, '');
  if (!/^\d{10,15}$/.test(digits)) return null;
  if (!contact.trim().startsWith('+') && digits.length <= 11) digits = `55${digits}`;
  return digits;
}

function renderDrawing() {
  const locked = Boolean(drawing.drawnAt);
  const count = drawing.participants.length;
  $('#list-count').textContent = `(${count})`;
  $('#big-count').textContent = count;
  $('#empty-list').hidden = count > 0;
  $('#value').value = drawing.suggestedValue ?? '';
  $('#date').value = drawing.revealDate ?? '';
  $('#description').value = drawing.description ?? '';
  const list = $('#participant-list');
  const shares = $('#share-list');
  list.replaceChildren();
  shares.replaceChildren();
  for (const person of drawing.participants) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = person.name;
    item.append(name);
    if (!locked) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.textContent = 'Remover';
      remove.setAttribute('aria-label', `Remover ${person.name}`);
      remove.addEventListener('click', () => run(async () => {
        await api(drawingUrl(`/participants/${person.id}`), { method: 'DELETE' });
        await loadDrawing();
        message('Pessoa removida.');
      }));
      item.append(remove);
    }
    list.append(item);

    if (locked) {
      const row = document.createElement('div');
      row.className = 'share-item';
      const label = document.createElement('strong');
      label.textContent = person.name;
      const actions = document.createElement('div');
      actions.className = 'share-actions';
      const link = linkFor('resultado', person.resultToken);
      const copy = document.createElement('button');
      copy.className = 'button button-outline';
      copy.textContent = 'Copiar link';
      copy.addEventListener('click', () => copyLink(link));
      actions.append(copy);
      const phone = phoneForWhatsApp(person.contact);
      if (phone && $('#whatsapp-enabled').checked) {
        const whatsapp = document.createElement('a');
        whatsapp.className = 'button button-primary';
        whatsapp.href = `https://wa.me/${phone}?text=${encodeURIComponent(`Oi, ${person.name}! Seu resultado do amigo secreto está aqui: ${link}`)}`;
        whatsapp.target = '_blank';
        whatsapp.rel = 'noopener noreferrer';
        whatsapp.textContent = 'WhatsApp ↗';
        actions.append(whatsapp);
      }
      row.append(label, actions);
      shares.append(row);
    }
  }
  $('#share-section').hidden = !locked;
  updateControls();
}

async function loadDrawing() {
  const unsavedSettings = drawing && !drawing.drawnAt ? settings() : null;
  drawing = await api(drawingUrl());
  renderDrawing();
  if (unsavedSettings && !drawing.drawnAt) {
    $('#value').value = unsavedSettings.suggestedValue;
    $('#date').value = unsavedSettings.revealDate;
    $('#description').value = unsavedSettings.description;
  }
}

function showResult(data) {
  $('#result-participant').textContent = data.participantName;
  $('#result-pending').hidden = !data.pending;
  $('#result-revealed').hidden = data.pending;
  $('#result-recipient').textContent = data.recipientName;
  const details = [
    ['#result-gift', data.giftSuggestion && `Sugestão de presente: ${data.giftSuggestion}`],
    ['#result-value', data.suggestedValue != null && `Valor sugerido: ${Number(data.suggestedValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`],
    ['#result-date', data.revealDate && `Data da revelação: ${data.revealDate.split('-').reverse().join('/')}`]
  ];
  details.forEach(([selector, text]) => {
    const element = $(selector);
    element.hidden = !text;
    element.textContent = text || '';
  });
}

async function navigate() {
  message('');
  landing.hidden = true;
  createSection.hidden = true;
  saveOrganizerSection.hidden = true;
  organizer.hidden = true;
  resultSection.hidden = true;
  invitationSection.hidden = true;
  drawing = null;
  const params = new URLSearchParams(location.hash.slice(1));
  const owner = params.get('organizador');
  const saveOwner = params.get('guardar');
  const result = params.get('resultado');
  const invitation = params.get('convite');
  if (saveOwner) {
    organizerToken = saveOwner;
    $('#organizer-link').value = linkFor('organizador', organizerToken);
    saveOrganizerSection.hidden = false;
  } else if (owner) {
    organizerToken = owner;
    await loadDrawing();
    organizer.hidden = false;
  } else if (result) {
    const data = await api(`/api/results/${encodeURIComponent(result)}`);
    showResult(data);
    resultSection.hidden = false;
  } else if (invitation) {
    invitationToken = invitation;
    const data = await api(`/api/invitations/${encodeURIComponent(invitationToken)}`);
    const details = [
      ['#invitation-description', data.description],
      ['#invitation-value', data.suggestedValue != null && `Valor sugerido: ${Number(data.suggestedValue).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`],
      ['#invitation-date', data.revealDate && `Data da revelação: ${data.revealDate.split('-').reverse().join('/')}`]
    ];
    details.forEach(([selector, text]) => {
      $(selector).hidden = !text;
      $(selector).textContent = text || '';
    });
    $('#invitation-closed').hidden = !data.closed;
    $('#invitation-form').hidden = data.closed;
    $('#invitation-form').reset();
    $('#registration-success').hidden = true;
    invitationSection.hidden = false;
  } else if (params.has('criar')) {
    createSection.hidden = false;
  } else {
    landing.hidden = false;
  }
}

$('#start').addEventListener('click', () => { location.hash = 'criar'; });
const createForm = $('#create-form');
createForm.querySelectorAll('input').forEach((input) => {
  input.addEventListener('input', () => input.setCustomValidity(''));
});
const organizerPhone = $('#organizer-phone');
organizerPhone.addEventListener('beforeinput', (event) => {
  const { value, selectionStart: start, selectionEnd: end } = organizerPhone;
  if (start !== end || start == null || !/^[\d\s().-]*$/.test(value) || value.replace(/\D/g, '').length > 11) return;
  if (event.inputType === 'deleteContentBackward' && start > 0 && /\D/.test(value[start - 1])) {
    let position = start;
    while (position > 0 && /\D/.test(value[position - 1])) position--;
    if (position > 0) organizerPhone.setSelectionRange(position - 1, start);
  } else if (event.inputType === 'deleteContentForward' && start < value.length && /\D/.test(value[start])) {
    let position = start;
    while (position < value.length && /\D/.test(value[position])) position++;
    if (position < value.length) organizerPhone.setSelectionRange(start, position + 1);
  }
});
organizerPhone.addEventListener('input', () => {
  const { value, selectionStart } = organizerPhone;
  const digits = value.replace(/\D/g, '');
  if (!/^[\d\s().-]*$/.test(value) || digits.length > 11) return;
  const caretDigits = value.slice(0, selectionStart).replace(/\D/g, '').length;
  let formatted = digits ? `(${digits.slice(0, 2)}` : '';
  if (digits.length > 2) {
    const split = digits.length > 10 ? 5 : 4;
    const number = digits.slice(2);
    formatted += `) ${number.slice(0, split)}`;
    if (number.length > split) formatted += `-${number.slice(split)}`;
  }
  organizerPhone.value = formatted;
  let caret = 0;
  let seen = 0;
  while (caret < formatted.length && seen < caretDigits) {
    if (/\d/.test(formatted[caret])) seen++;
    caret++;
  }
  organizerPhone.setSelectionRange(caret, caret);
});
createForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = $('#organizer-name');
  const email = $('#organizer-email');
  const phone = organizerPhone;
  const nameValue = name.value.trim();
  const emailValue = email.value.trim();
  const phoneValue = phone.value.trim();
  name.setCustomValidity(/[\p{L}]/u.test(nameValue) && /^[\p{L}\p{M}\s.'’-]+$/u.test(nameValue) ? '' : 'Informe um nome válido.');
  email.setCustomValidity(/^[a-zA-Z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_\x60{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(emailValue) ? '' : 'Informe um e-mail válido.');
  phone.setCustomValidity(/^\+?[\d\s().-]+$/.test(phoneValue) && /^\d{10,15}$/.test(phoneValue.replace(/\D/g, '')) ? '' : 'Informe um telefone válido, com DDD.');
  if (!createForm.reportValidity()) return;
  run(async () => {
    const data = await api('/api/drawings', {
      method: 'POST', body: JSON.stringify({ name: nameValue, email: emailValue, phone: phoneValue, consent: $('#organizer-consent').checked })
    });
    location.hash = `guardar=${encodeURIComponent(data.organizerToken)}`;
  });
});

$('#copy-new-organizer').addEventListener('click', () => copyLink(linkFor('organizador', organizerToken)));
$('#continue-to-organizer').addEventListener('click', () => {
  location.hash = `organizador=${encodeURIComponent(organizerToken)}`;
});
$('#copy-organizer').addEventListener('click', () => copyLink(linkFor('organizador', organizerToken)));
$('#copy-invitation').addEventListener('click', () => copyLink(linkFor('convite', drawing.invitationToken)));
$('#copy-result').addEventListener('click', () => copyLink($('#personal-result-link').href));
$('#register-another').addEventListener('click', () => {
  const form = $('#invitation-form');
  form.reset();
  $('#registration-success').hidden = true;
  $('#personal-result-link').removeAttribute('href');
  $('#personal-result-link').textContent = '';
  message('');
  form.hidden = false;
  $('#guest-name').focus();
});
$('#invitation-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  run(async () => {
    const result = await api(`/api/invitations/${encodeURIComponent(invitationToken)}/participants`, {
      method: 'POST', body: JSON.stringify(data)
    });
    const link = linkFor('resultado', result.resultToken);
    $('#personal-result-link').href = link;
    $('#personal-result-link').textContent = link;
    form.hidden = true;
    $('#registration-success').hidden = false;
  });
});
$('#whatsapp-enabled').addEventListener('change', renderDrawing);
$('#participant-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  run(async () => {
    await api(drawingUrl('/participants'), { method: 'POST', body: JSON.stringify(data) });
    form.reset();
    await loadDrawing();
    message('Pessoa adicionada com sucesso.');
  });
});

function settings() {
  return { description: $('#description').value, suggestedValue: $('#value').value, revealDate: $('#date').value };
}
async function saveSettings() {
  await api(drawingUrl('/settings'), { method: 'PUT', body: JSON.stringify(settings()) });
}
$('#settings-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  run(async () => {
    await saveSettings();
    await loadDrawing();
    message('Configurações salvas.');
  });
});
$('#draw-button').addEventListener('click', () => {
  if (!$('#settings-form').reportValidity()) return;
  if (!window.confirm('Realizar o sorteio agora? Depois não será possível alterar participantes ou configurações.')) return;
  run(async () => {
    await saveSettings();
    await api(drawingUrl('/draw'), { method: 'POST' });
    await loadDrawing();
    message('Sorteio realizado! Compartilhe cada link individualmente.');
    $('#share-section').scrollIntoView({ behavior: 'smooth' });
  });
});

window.addEventListener('hashchange', () => run(navigate));
run(navigate);
