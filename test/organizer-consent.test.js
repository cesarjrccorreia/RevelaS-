const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

test('cadastro do organizador exige aceite explícito', async (t) => {
  const queries = [];
  const pool = { query: async (...args) => { queries.push(args); } };
  const server = createApp(pool).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const url = `http://127.0.0.1:${server.address().port}/api/drawings`;
  const organizer = { name: 'Ana', email: 'ana@example.com', phone: '(11) 99999-9999' };

  for (const consent of [undefined, false, 'true', 1]) {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...organizer, consent })
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /tratamento dos seus dados/);
  }
  assert.equal(queries.length, 0);

  const response = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...organizer, consent: true })
  });
  assert.equal(response.status, 201);
  assert.equal(queries.length, 1);
});
