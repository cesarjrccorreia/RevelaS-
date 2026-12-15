const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { Pool } = require('pg');
const { initializeDatabase } = require('../src/database');
const { createApp } = require('../src/app');

test('convites, migração e resultados individuais', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const schema = `revelaso_test_${randomBytes(8).toString('hex')}`;
  const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL, options: `-c search_path=${schema}` });
  t.after(async () => {
    await pool.end();
    await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
    await admin.end();
  });

  await pool.query(`CREATE TABLE drawings (
    id SERIAL PRIMARY KEY, organizer_token TEXT NOT NULL UNIQUE,
    suggested_value NUMERIC(10, 2), reveal_date DATE, drawn_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await pool.query("INSERT INTO drawings (organizer_token) VALUES ('old-organizer')");
  await initializeDatabase(pool);
  const legacy = await pool.query("SELECT invitation_token, organizer_consent_at FROM drawings WHERE organizer_token = 'old-organizer'");
  assert.match(legacy.rows[0].invitation_token, /^[a-f0-9]{64}$/);
  assert.equal(legacy.rows[0].organizer_consent_at, null);
  await initializeDatabase(pool);
  const migratedAgain = await pool.query("SELECT invitation_token FROM drawings WHERE organizer_token = 'old-organizer'");
  assert.equal(migratedAgain.rows[0].invitation_token, legacy.rows[0].invitation_token);

  const server = createApp(pool).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, method = 'GET', body) {
    const response = await fetch(base + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body && JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
  }

  const validOrganizer = { name: '  André D’Ávila  ', email: '  andre@example.com  ', phone: ' (11) 99999-9999 ', consent: true };
  for (const invalid of [
    {},
    { ...validOrganizer, consent: undefined },
    { ...validOrganizer, consent: false },
    { ...validOrganizer, consent: 'true' },
    { ...validOrganizer, name: '12345' },
    { ...validOrganizer, name: '   ' },
    { ...validOrganizer, email: 'andre@example' },
    { ...validOrganizer, email: 'andre@example..com' },
    { ...validOrganizer, email: 'andre()@example.com' },
    { ...validOrganizer, email: 'andre@-example.com' },
    { ...validOrganizer, phone: '123456789' },
    { ...validOrganizer, phone: '(11) 99999-999a' }
  ]) {
    assert.equal((await request('/api/drawings', 'POST', invalid)).status, 400);
  }
  assert.equal((await pool.query('SELECT count(*)::int AS count FROM drawings')).rows[0].count, 1);
  const created = await request('/api/drawings', 'POST', validOrganizer);
  assert.equal(created.status, 201);
  const savedOrganizer = await pool.query(
    'SELECT organizer_name, organizer_email, organizer_phone, organizer_consent_at FROM drawings WHERE organizer_token = $1',
    [created.data.organizerToken]
  );
  const { organizer_consent_at: consentAt, ...organizerData } = savedOrganizer.rows[0];
  assert.deepEqual(organizerData, {
    organizer_name: 'André D’Ávila', organizer_email: 'andre@example.com', organizer_phone: '(11) 99999-9999'
  });
  assert.ok(consentAt instanceof Date);
  const organizer = `/api/drawings/${created.data.organizerToken}`;
  const drawing = await request(organizer);
  const invitation = `/api/invitations/${drawing.data.invitationToken}`;
  assert.notEqual(drawing.data.invitationToken, created.data.organizerToken);
  assert.notEqual(drawing.data.invitationToken, legacy.rows[0].invitation_token);
  assert.equal((await request('/api/invitations/invalid')).status, 404);
  assert.equal((await request(`${organizer}/settings`, 'PUT', { description: 'x'.repeat(2001) })).status, 400);
  assert.equal((await request(`${organizer}/settings`, 'PUT', {
    description: 'Festa de fim de ano\nTraga alegria!', suggestedValue: '50.00', revealDate: '2027-12-20'
  })).status, 200);
  const publicInvitation = await request(invitation);
  assert.deepEqual(publicInvitation.data, {
    description: 'Festa de fim de ano\nTraga alegria!', suggestedValue: '50.00',
    revealDate: '2027-12-20', closed: false
  });
  assert.equal((await request(`${invitation}/participants`, 'POST', { name: 'Ana', contact: 'inválido' })).status, 400);
  const guest = await request(`${invitation}/participants`, 'POST', {
    name: 'Ana', contact: 'ana@example.com', giftSuggestion: 'Livro'
  });
  assert.equal(guest.status, 201);
  assert.match(guest.data.resultToken, /^[a-f0-9]{64}$/);
  const resultPath = `/api/results/${guest.data.resultToken}`;
  assert.deepEqual((await request(resultPath)).data, { participantName: 'Ana', pending: true });

  for (const name of ['Bia', 'Caio']) {
    assert.equal((await request(`${organizer}/participants`, 'POST', {
      name, contact: `${name}@example.com`
    })).status, 201);
  }
  const beforeDraw = await request(organizer);
  assert.ok(beforeDraw.data.participants.every((person) => person.resultToken === null));
  assert.equal((await request(`${organizer}/draw`, 'POST')).status, 200);
  const afterDraw = await request(organizer);
  assert.equal(afterDraw.data.participants.find((person) => person.name === 'Ana').resultToken, guest.data.resultToken);
  const result = await request(resultPath);
  assert.equal(result.status, 200);
  assert.equal(result.data.pending, false);
  assert.ok(['Bia', 'Caio'].includes(result.data.recipientName));
  assert.equal((await request(invitation)).data.closed, true);
  assert.equal((await request(`${invitation}/participants`, 'POST', {
    name: 'Dora', contact: 'dora@example.com'
  })).status, 409);
  assert.equal((await request(`${organizer}/settings`, 'PUT', { description: 'alterada' })).status, 409);
  assert.equal((await request('/api/results/invalid')).status, 404);
});
