const env = require('./config/env');
const { getDb } = require('./db/connection');
const { runMigrations } = require('./db/migrate');
const app = require('./app');

function start() {
  getDb();
  runMigrations();

  app.listen(env.port, () => {
    console.log(`FoodBridge server running on http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

start();
