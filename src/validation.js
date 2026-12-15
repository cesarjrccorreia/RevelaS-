class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value, label, maxLength, required = false) {
  if (value == null && !required) return null;
  if (typeof value !== 'string') throw new AppError(400, `${label} inválido.`);
  const result = value.trim();
  if (!result && required) throw new AppError(400, `Informe ${label.toLowerCase()}.`);
  if (result.length > maxLength) throw new AppError(400, `${label} deve ter no máximo ${maxLength} caracteres.`);
  return result || null;
}

function validateParticipant(body) {
  const name = text(body.name, 'Nome', 100, true);
  const contact = text(body.contact, 'Contato', 150, true);
  const giftSuggestion = text(body.giftSuggestion, 'Sugestão de presente', 500);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  const phone = /^\+?[\d\s().-]+$/.test(contact) && /^\d{10,15}$/.test(contact.replace(/\D/g, ''));
  if (!email && !phone) throw new AppError(400, 'Informe um e-mail ou número de WhatsApp válido, com DDD.');
  return { name, contact, giftSuggestion };
}

function validateOrganizer(body) {
  const name = text(body.name, 'Nome', 100, true);
  const email = text(body.email, 'E-mail', 150, true);
  const phone = text(body.phone, 'Telefone', 30, true);
  if (!/[\p{L}]/u.test(name) || !/^[\p{L}\p{M}\s.'’-]+$/u.test(name)) {
    throw new AppError(400, 'Informe um nome válido.');
  }
  if (!/^[a-zA-Z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_\x60{|}~-]+)*@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/.test(email)) {
    throw new AppError(400, 'Informe um e-mail válido.');
  }
  if (!/^\+?[\d\s().-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g, ''))) {
    throw new AppError(400, 'Informe um telefone válido, com DDD.');
  }
  if (body.consent !== true) throw new AppError(400, 'É necessário aceitar o tratamento dos seus dados pessoais.');
  return { name, email, phone };
}

function validateSettings(body) {
  const description = text(body.description, 'Descrição do evento', 2000);
  let suggestedValue = null;
  if (body.suggestedValue !== '' && body.suggestedValue != null) {
    const value = body.suggestedValue;
    if ((typeof value !== 'number' && typeof value !== 'string') ||
        (typeof value === 'string' && !/^\d+(?:\.\d{1,2})?$/.test(value)) ||
        !Number.isFinite(Number(value)) || Number(value) < 0 ||
        Number(value) > 99999999.99 ||
        Math.abs(Number(value) * 100 - Math.round(Number(value) * 100)) > 1e-7) {
      throw new AppError(400, 'Informe um valor sugerido válido.');
    }
    suggestedValue = Number(value).toFixed(2);
  }
  const revealDate = text(body.revealDate, 'Data de revelação', 10);
  if (revealDate) {
    const parsed = new Date(`${revealDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(revealDate) || revealDate.startsWith('0000-') || Number.isNaN(parsed.getTime()) ||
        parsed.toISOString().slice(0, 10) !== revealDate) {
      throw new AppError(400, 'Informe uma data de revelação válida.');
    }
  }
  return { description, suggestedValue, revealDate };
}

module.exports = { AppError, validateOrganizer, validateParticipant, validateSettings };
