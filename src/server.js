require('dotenv').config();
const { Pool } = require('pg');
const { createApp } = require('./app');
const { initializeDatabase } = require('./database');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('Defina DATABASE_URL no arquivo .env.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await initializeDatabase(pool);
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
