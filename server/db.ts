import "dotenv/config";
import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import ws from "ws";
import * as schema from "../shared/schema.js";

// Configure WebSocket for Neon (self-hosted compatibility)
neonConfig.webSocketConstructor = ws;

// Validate database configuration
if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Please configure your PostgreSQL database connection."
  );
}

console.log(`[DB] Connecting to database: ${process.env.DATABASE_URL.split('@')[1] || 'localhost'}`);

// Create connection pool with optimized settings for self-hosted server
export const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  max: parseInt(process.env.DB_POOL_SIZE || "20"),
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT || "10000"),
  connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT || "10000"),
});

// Initialize Drizzle with full schema
export const db = drizzle({ client: pool, schema });

// Database health check function
export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    console.log('[DB] ✅ Database connection successful');
    return true;
  } catch (error) {
    console.error('[DB] ❌ Database connection failed:', error);
    return false;
  }
}

// Initialize database on startup
checkDatabaseConnection().then((connected) => {
  if (!connected) {
    console.error('[DB] Fatal: Could not connect to database');
    process.exit(1);
  }
});

// Graceful shutdown handler
process.on('SIGINT', async () => {
  console.log('[DB] Closing database connections...');
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('[DB] Closing database connections...');
  await pool.end();
  process.exit(0);
});