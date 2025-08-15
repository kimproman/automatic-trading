import { sql } from 'drizzle-orm';
import {
  index,
  jsonb,
  pgTable,
  timestamp,
  varchar,
  integer,
  boolean,
  decimal,
  text,
  uuid,
  serial,
  primaryKey
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table (mandatory for authentication)
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User management table (optimized for self-hosted server)
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: varchar("username", { length: 50 }).unique().notNull(),
  email: varchar("email", { length: 100 }).unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  firstName: varchar("first_name", { length: 50 }),
  lastName: varchar("last_name", { length: 50 }),
  profileImageUrl: varchar("profile_image_url", { length: 500 }),
  role: varchar("role", { length: 20 }).default("user").notNull(), // 'user', 'admin', 'premium'
  isActive: boolean("is_active").default(true).notNull(),
  lastLoginAt: timestamp("last_login_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Exchange API credentials (encrypted storage)
export const exchanges = pgTable("exchanges", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  exchange: varchar("exchange", { length: 20 }).notNull(), // 'upbit', 'binance'
  apiKey: text("api_key").notNull(), // encrypted
  apiSecret: text("api_secret").notNull(), // encrypted
  passphrase: text("passphrase"), // for some exchanges
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_exchanges_user_exchange").on(table.userId, table.exchange)
]);

// Supported cryptocurrencies
export const cryptocurrencies = pgTable("cryptocurrencies", {
  id: serial("id").primaryKey(),
  symbol: varchar("symbol", { length: 10 }).unique().notNull(), // 'BTC', 'ETH'
  name: varchar("name", { length: 50 }).notNull(), // 'Bitcoin', 'Ethereum'
  upbitMarket: varchar("upbit_market", { length: 20 }), // 'KRW-BTC'
  binanceSymbol: varchar("binance_symbol", { length: 20 }), // 'BTCUSDT'
  isActive: boolean("is_active").default(true).notNull(),
  priority: integer("priority").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Trading settings (optimized for automated trading)
export const tradingSettings = pgTable("trading_settings", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).unique().notNull(),
  
  // Basic trading parameters
  entryPremiumRate: decimal("entry_premium_rate", { precision: 10, scale: 4 }).default("2.5").notNull(),
  exitPremiumRate: decimal("exit_premium_rate", { precision: 10, scale: 4 }).default("1.0").notNull(),
  stopLossRate: decimal("stop_loss_rate", { precision: 10, scale: 4 }).default("-1.5").notNull(),
  maxPositions: integer("max_positions").default(5).notNull(),
  isAutoTrading: boolean("is_auto_trading").default(false).notNull(),
  
  // Kimchi premium specific settings
  maxInvestmentAmount: decimal("max_investment_amount", { precision: 20, scale: 2 }).default("10000000").notNull(),
  kimchiEntryRate: decimal("kimchi_entry_rate", { precision: 10, scale: 4 }).default("1.1").notNull(),
  kimchiExitRate: decimal("kimchi_exit_rate", { precision: 10, scale: 4 }).default("1.5").notNull(),
  kimchiToleranceRate: decimal("kimchi_tolerance_rate", { precision: 10, scale: 4 }).default("0.1").notNull(),
  
  // Advanced settings
  binanceLeverage: integer("binance_leverage").default(3).notNull(),
  upbitEntryAmount: decimal("upbit_entry_amount", { precision: 20, scale: 2 }).default("10000000").notNull(),
  
  // Risk management
  dailyLossLimit: decimal("daily_loss_limit", { precision: 10, scale: 2 }).default("500000").notNull(),
  maxPositionSize: decimal("max_position_size", { precision: 10, scale: 2 }).default("2000000").notNull(),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_trading_settings_user_auto").on(table.userId, table.isAutoTrading)
]);

// Kimchi premium historical data
export const kimchiPremiums = pgTable("kimchi_premiums", {
  id: serial("id").primaryKey(),
  symbol: varchar("symbol", { length: 10 }).notNull(),
  upbitPrice: decimal("upbit_price", { precision: 20, scale: 2 }).notNull(),
  binancePrice: decimal("binance_price", { precision: 20, scale: 2 }).notNull(),
  exchangeRate: decimal("exchange_rate", { precision: 10, scale: 4 }).notNull(),
  premiumRate: decimal("premium_rate", { precision: 10, scale: 4 }).notNull(),
  premiumAmount: decimal("premium_amount", { precision: 20, scale: 2 }).notNull(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
}, (table) => [
  index("idx_kimchi_premiums_symbol_time").on(table.symbol, table.timestamp),
  index("idx_kimchi_premiums_timestamp").on(table.timestamp)
]);

// Trading strategies (for multi-strategy support)
export const tradingStrategies = pgTable("trading_strategies", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  name: varchar("name", { length: 100 }).notNull(),
  symbol: varchar("symbol", { length: 10 }).notNull(),
  
  // Strategy parameters
  entryRate: decimal("entry_rate", { precision: 10, scale: 4 }).notNull(),
  exitRate: decimal("exit_rate", { precision: 10, scale: 4 }).notNull(),
  tolerance: decimal("tolerance", { precision: 10, scale: 4 }).default("0.1").notNull(),
  leverage: integer("leverage").default(1).notNull(),
  investmentAmount: decimal("investment_amount", { precision: 20, scale: 2 }).notNull(),
  
  // Strategy status
  isActive: boolean("is_active").default(true).notNull(),
  isAutoTrading: boolean("is_auto_trading").default(false).notNull(),
  
  // Performance tracking
  totalTrades: integer("total_trades").default(0).notNull(),
  successfulTrades: integer("successful_trades").default(0).notNull(),
  totalProfit: decimal("total_profit", { precision: 20, scale: 2 }).default("0").notNull(),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_strategies_user_active").on(table.userId, table.isActive),
  index("idx_strategies_user_symbol").on(table.userId, table.symbol)
]);

// Trading positions (optimized for real-time tracking)
export const positions = pgTable("positions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  strategyId: integer("strategy_id").references(() => tradingStrategies.id),
  symbol: varchar("symbol", { length: 10 }).notNull(),
  
  // Position details
  type: varchar("type", { length: 20 }).default("kimchi_arbitrage").notNull(),
  status: varchar("status", { length: 20 }).default("open").notNull(), // 'open', 'closed', 'liquidated'
  side: varchar("side", { length: 10 }).notNull(), // 'long', 'short', 'hedge'
  
  // Entry information
  entryPrice: decimal("entry_price", { precision: 20, scale: 8 }).notNull(),
  quantity: decimal("quantity", { precision: 20, scale: 8 }).notNull(),
  entryPremiumRate: decimal("entry_premium_rate", { precision: 10, scale: 4 }).notNull(),
  
  // Current status
  currentPrice: decimal("current_price", { precision: 20, scale: 8 }),
  currentPremiumRate: decimal("current_premium_rate", { precision: 10, scale: 4 }),
  
  // Exit information
  exitPrice: decimal("exit_price", { precision: 20, scale: 8 }),
  exitPremiumRate: decimal("exit_premium_rate", { precision: 10, scale: 4 }),
  
  // P&L tracking
  unrealizedPnL: decimal("unrealized_pnl", { precision: 20, scale: 2 }).default("0"),
  realizedPnL: decimal("realized_pnl", { precision: 20, scale: 2 }).default("0"),
  
  // Exchange order IDs
  upbitOrderId: varchar("upbit_order_id", { length: 100 }),
  binanceOrderId: varchar("binance_order_id", { length: 100 }),
  
  // Timestamps
  entryTime: timestamp("entry_time").defaultNow().notNull(),
  exitTime: timestamp("exit_time"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  index("idx_positions_user_status").on(table.userId, table.status),
  index("idx_positions_user_symbol").on(table.userId, table.symbol),
  index("idx_positions_strategy").on(table.strategyId),
  index("idx_positions_entry_time").on(table.entryTime)
]);

// Individual trade records
export const trades = pgTable("trades", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  positionId: integer("position_id").references(() => positions.id),
  symbol: varchar("symbol", { length: 10 }).notNull(),
  
  // Trade details
  side: varchar("side", { length: 10 }).notNull(), // 'buy', 'sell'
  exchange: varchar("exchange", { length: 20 }).notNull(), // 'upbit', 'binance'
  orderType: varchar("order_type", { length: 20 }).default("market").notNull(),
  
  // Price and quantity
  price: decimal("price", { precision: 20, scale: 8 }).notNull(),
  quantity: decimal("quantity", { precision: 20, scale: 8 }).notNull(),
  fee: decimal("fee", { precision: 20, scale: 8 }).default("0").notNull(),
  
  // Exchange information
  exchangeOrderId: varchar("exchange_order_id", { length: 100 }),
  exchangeTradeId: varchar("exchange_trade_id", { length: 100 }),
  
  // Timestamps
  executedAt: timestamp("executed_at").defaultNow().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_trades_user_symbol").on(table.userId, table.symbol),
  index("idx_trades_position").on(table.positionId),
  index("idx_trades_executed_at").on(table.executedAt)
]);

// System alerts and notifications
export const systemAlerts = pgTable("system_alerts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  type: varchar("type", { length: 50 }).notNull(), // 'trade', 'error', 'warning', 'info'
  title: varchar("title", { length: 200 }).notNull(),
  message: text("message").notNull(),
  data: jsonb("data"), // additional structured data
  isRead: boolean("is_read").default(false).notNull(),
  priority: varchar("priority", { length: 10 }).default("normal").notNull(), // 'low', 'normal', 'high', 'critical'
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_alerts_user_read").on(table.userId, table.isRead),
  index("idx_alerts_created_at").on(table.createdAt)
]);

// Performance analytics
export const performanceStats = pgTable("performance_stats", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id).notNull(),
  date: varchar("date", { length: 10 }).notNull(), // 'YYYY-MM-DD'
  
  // Daily statistics
  totalTrades: integer("total_trades").default(0).notNull(),
  successfulTrades: integer("successful_trades").default(0).notNull(),
  dailyProfit: decimal("daily_profit", { precision: 20, scale: 2 }).default("0").notNull(),
  dailyVolume: decimal("daily_volume", { precision: 20, scale: 2 }).default("0").notNull(),
  
  // Performance metrics
  winRate: decimal("win_rate", { precision: 5, scale: 2 }).default("0").notNull(),
  avgProfitPerTrade: decimal("avg_profit_per_trade", { precision: 20, scale: 2 }).default("0").notNull(),
  maxDrawdown: decimal("max_drawdown", { precision: 20, scale: 2 }).default("0").notNull(),
  
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_performance_user_date").on(table.userId, table.date)
]);

// Type exports for TypeScript
export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Exchange = typeof exchanges.$inferSelect;
export type InsertExchange = typeof exchanges.$inferInsert;
export type TradingSettings = typeof tradingSettings.$inferSelect;
export type InsertTradingSettings = typeof tradingSettings.$inferInsert;
export type Position = typeof positions.$inferSelect;
export type InsertPosition = typeof positions.$inferInsert;
export type Trade = typeof trades.$inferSelect;
export type InsertTrade = typeof trades.$inferInsert;
export type TradingStrategy = typeof tradingStrategies.$inferSelect;
export type InsertTradingStrategy = typeof tradingStrategies.$inferInsert;
export type KimchiPremium = typeof kimchiPremiums.$inferSelect;
export type InsertKimchiPremium = typeof kimchiPremiums.$inferInsert;
export type SystemAlert = typeof systemAlerts.$inferSelect;
export type InsertSystemAlert = typeof systemAlerts.$inferInsert;

// Zod validation schemas
export const insertUserSchema = createInsertSchema(users);
export const insertTradingSettingsSchema = createInsertSchema(tradingSettings);
export const insertPositionSchema = createInsertSchema(positions);
export const insertTradeSchema = createInsertSchema(trades);
export const insertTradingStrategySchema = createInsertSchema(tradingStrategies);

export type InsertUserType = z.infer<typeof insertUserSchema>;
export type InsertTradingSettingsType = z.infer<typeof insertTradingSettingsSchema>;
export type InsertPositionType = z.infer<typeof insertPositionSchema>;
export type InsertTradeType = z.infer<typeof insertTradeSchema>;
export type InsertTradingStrategyType = z.infer<typeof insertTradingStrategySchema>;