const $ = (selector) => document.querySelector(selector);
const landing = $('#landing');
const organizer = $('#organizer');
const resultSection = $('#result-section');
const notice = $('#notice');
let organizerToken = null;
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
  $('#settings-form').querySelectorAll('input, button').forEach((element) => { element.disabled = locked || busy; });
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
  }
}

function showResult(data) {
  $('#result-participant').textContent = data.participantName;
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
  organizer.hidden = true;
  resultSection.hidden = true;
  drawing = null;
  const params = new URLSearchParams(location.hash.slice(1));
  const owner = params.get('organizador');
  const result = params.get('resultado');
  if (owner) {
    organizerToken = owner;
    await loadDrawing();
    organizer.hidden = false;
  } else if (result) {
    const data = await api(`/api/results/${encodeURIComponent(result)}`);
    showResult(data);
    resultSection.hidden = false;
  } else {
    landing.hidden = false;
  }
}

$('#start').addEventListener('click', () => run(async () => {
  const data = await api('/api/drawings', { method: 'POST' });
  location.hash = `organizador=${encodeURIComponent(data.organizerToken)}`;
}));

$('#copy-organizer').addEventListener('click', () => copyLink(linkFor('organizador', organizerToken)));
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
  return { suggestedValue: $('#value').value, revealDate: $('#date').value };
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
