const express = require('express');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { drawRecipients } = require('./draw');
const { AppError, validateOrganizer, validateParticipant, validateSettings } = require('./validation');

const token = () => randomBytes(32).toString('hex');
const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res)).catch(next);

function createApp(pool) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Content-Type-Options', 'nosniff');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '16kb' }));

  async function transaction(callback) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async function getDrawing(client, organizerToken, lock = false) {
    const result = await client.query(
      `SELECT id, invitation_token AS "invitationToken", description, suggested_value AS "suggestedValue",
              to_char(reveal_date, 'YYYY-MM-DD') AS "revealDate", drawn_at AS "drawnAt"
         FROM drawings WHERE organizer_token = $1${lock ? ' FOR UPDATE' : ''}`,
      [organizerToken]
    );
    if (!result.rows.length) throw new AppError(404, 'Sorteio não encontrado. Confira seu link.');
    return result.rows[0];
  }

  function ensureOpen(drawing) {
    if (drawing.drawnAt) throw new AppError(409, 'Este sorteio já foi realizado e não pode ser alterado.');
  }

  app.post('/api/drawings', route(async (req, res) => {
    const organizer = validateOrganizer(req.body || {});
    const organizerToken = token();
    await pool.query(
      'INSERT INTO drawings (organizer_token, invitation_token, organizer_name, organizer_email, organizer_phone, organizer_consent_at) VALUES ($1, $2, $3, $4, $5, NOW())',
      [organizerToken, token(), organizer.name, organizer.email, organizer.phone]
    );
    res.status(201).json({ organizerToken });
  }));

  async function getInvitation(client, invitationToken, lock = false) {
    const result = await client.query(
      `SELECT id, description, suggested_value AS "suggestedValue",
              to_char(reveal_date, 'YYYY-MM-DD') AS "revealDate", drawn_at AS "drawnAt"
         FROM drawings WHERE invitation_token = $1${lock ? ' FOR UPDATE' : ''}`,
      [invitationToken]
    );
    if (!result.rows.length) throw new AppError(404, 'Convite não encontrado. Confira seu link.');
    return result.rows[0];
  }

  app.get('/api/invitations/:invitationToken', route(async (req, res) => {
    const { description, suggestedValue, revealDate, drawnAt } = await getInvitation(pool, req.params.invitationToken);
    res.json({ description, suggestedValue, revealDate, closed: Boolean(drawnAt) });
  }));

  app.post('/api/invitations/:invitationToken/participants', route(async (req, res) => {
    const participant = validateParticipant(req.body || {});
    const resultToken = token();
    await transaction(async (client) => {
      const drawing = await getInvitation(client, req.params.invitationToken, true);
      ensureOpen(drawing);
      await client.query(
        'INSERT INTO participants (drawing_id, name, contact, gift_suggestion, result_token) VALUES ($1, $2, $3, $4, $5)',
        [drawing.id, participant.name, participant.contact, participant.giftSuggestion, resultToken]
      );
    });
    res.status(201).json({ resultToken });
  }));

  app.get('/api/drawings/:organizerToken', route(async (req, res) => {
    const drawing = await getDrawing(pool, req.params.organizerToken);
    const participants = await pool.query(
      `SELECT id, name, contact, gift_suggestion AS "giftSuggestion",
              CASE WHEN $2::boolean THEN result_token ELSE NULL END AS "resultToken"
         FROM participants WHERE drawing_id = $1 ORDER BY id`,
      [drawing.id, Boolean(drawing.drawnAt)]
    );
    res.json({ ...drawing, participants: participants.rows });
  }));

  app.post('/api/drawings/:organizerToken/participants', route(async (req, res) => {
    const participant = validateParticipant(req.body || {});
    await transaction(async (client) => {
      const drawing = await getDrawing(client, req.params.organizerToken, true);
      ensureOpen(drawing);
      await client.query(
        'INSERT INTO participants (drawing_id, name, contact, gift_suggestion, result_token) VALUES ($1, $2, $3, $4, $5)',
        [drawing.id, participant.name, participant.contact, participant.giftSuggestion, token()]
      );
    });
    res.status(201).json({ message: 'Pessoa adicionada.' });
  }));

  app.delete('/api/drawings/:organizerToken/participants/:id', route(async (req, res) => {
    if (!/^[1-9]\d{0,9}$/.test(req.params.id) || Number(req.params.id) > 2147483647) {
      throw new AppError(400, 'Participante inválido.');
    }
    await transaction(async (client) => {
      const drawing = await getDrawing(client, req.params.organizerToken, true);
      ensureOpen(drawing);
      const result = await client.query('DELETE FROM participants WHERE id = $1 AND drawing_id = $2', [req.params.id, drawing.id]);
      if (!result.rowCount) throw new AppError(404, 'Participante não encontrado.');
    });
    res.json({ message: 'Pessoa removida.' });
  }));

  app.put('/api/drawings/:organizerToken/settings', route(async (req, res) => {
    const settings = validateSettings(req.body || {});
    await transaction(async (client) => {
      const drawing = await getDrawing(client, req.params.organizerToken, true);
      ensureOpen(drawing);
      await client.query('UPDATE drawings SET description = $1, suggested_value = $2, reveal_date = $3 WHERE id = $4',
        [settings.description, settings.suggestedValue, settings.revealDate, drawing.id]);
    });
    res.json({ message: 'Configurações salvas.' });
  }));

  app.post('/api/drawings/:organizerToken/draw', route(async (req, res) => {
    await transaction(async (client) => {
      const drawing = await getDrawing(client, req.params.organizerToken, true);
      ensureOpen(drawing);
      const { rows } = await client.query('SELECT id FROM participants WHERE drawing_id = $1 ORDER BY id', [drawing.id]);
      if (rows.length < 3) throw new AppError(400, 'Adicione pelo menos 3 pessoas para realizar o sorteio.');
      const recipients = drawRecipients(rows);
      for (let i = 0; i < rows.length; i++) {
        await client.query('UPDATE participants SET recipient_id = $1 WHERE id = $2', [recipients[i].id, rows[i].id]);
      }
      await client.query('UPDATE drawings SET drawn_at = NOW() WHERE id = $1', [drawing.id]);
    });
    res.json({ message: 'Sorteio realizado!' });
  }));

  app.get('/api/results/:resultToken', route(async (req, res) => {
    const result = await pool.query(
      `SELECT giver.name AS "participantName", d.drawn_at AS "drawnAt", recipient.name AS "recipientName",
              recipient.gift_suggestion AS "giftSuggestion",
              d.suggested_value AS "suggestedValue", to_char(d.reveal_date, 'YYYY-MM-DD') AS "revealDate"
         FROM participants giver
         JOIN drawings d ON d.id = giver.drawing_id
         LEFT JOIN participants recipient ON recipient.id = giver.recipient_id AND recipient.drawing_id = d.id
        WHERE giver.result_token = $1`, [req.params.resultToken]
    );
    if (!result.rows.length) throw new AppError(404, 'Resultado não encontrado. Confira seu link.');
    const { drawnAt, ...data } = result.rows[0];
    if (!drawnAt) return res.json({ participantName: data.participantName, pending: true });
    if (!data.recipientName) throw new Error('Sorteio realizado sem destinatário para participante.');
    res.json({ ...data, pending: false });
  }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Endereço não encontrado.' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use((error, req, res, next) => {
    if (error instanceof AppError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dados inválidos.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Dados muito grandes.' });
    console.error('Erro ao processar solicitação:', error);
    res.status(500).json({ error: 'Não foi possível concluir a operação. Tente novamente.' });
  });
  return app;
}

module.exports = { createApp };
