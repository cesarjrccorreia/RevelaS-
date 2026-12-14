require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');
const { createApp } = require('./app');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL no arquivo .env.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const schema = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf8');
    await pool.query(schema);
    const port = process.env.PORT || 3000;
    createApp(pool).listen(port, () => console.log(`RevelaSó disponível em http://localhost:${port}`));
  } catch (error) {
    await pool.end();
    throw error;
  }
}

main().catch((error) => {
  console.error('Não foi possível iniciar o RevelaSó:', error.message);
  process.exitCode = 1;
});
