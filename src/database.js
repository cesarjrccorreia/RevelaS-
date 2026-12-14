const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes } = require('node:crypto');

async function initializeDatabase(pool) {
  const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schema);
    const { rows } = await client.query('SELECT id FROM drawings WHERE invitation_token IS NULL FOR UPDATE');
    for (const drawing of rows) {
      await client.query('UPDATE drawings SET invitation_token = $1 WHERE id = $2 AND invitation_token IS NULL',
        [randomBytes(32).toString('hex'), drawing.id]);
    }
    await client.query('ALTER TABLE drawings ALTER COLUMN invitation_token SET NOT NULL');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { initializeDatabase };
