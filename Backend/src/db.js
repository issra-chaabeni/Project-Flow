const { Pool } = require('pg');

if (process.env.NODE_ENV === 'test' && !process.env.DATABASE_URL_TEST) {
  throw new Error('DATABASE_URL_TEST est obligatoire pour la suite de tests.');
}

const pool = new Pool({
  connectionString: process.env.NODE_ENV === 'test'
    ? process.env.DATABASE_URL_TEST
    : process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000
});

pool.on('error', (error) => {
  console.error('Erreur inattendue PostgreSQL :', error.message);
});

const query = (text, values = []) => pool.query(text, values);

async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, transaction };
