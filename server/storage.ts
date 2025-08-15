import { db } from './db.js';
import { users, exchanges, tradingSettings, tradingStrategies, positions, systemAlerts } from '../shared/schema.js';
import { eq, and, desc, sql } from 'drizzle-orm';
import { encryptionService } from './utils/encryption.js';
import { authService } from './utils/auth.js';
import type { User, TradingSettings, InsertTradingStrategy, TradingStrategy } from '../shared/schema.js';

export interface IStorage {
  // User management
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(userData: {
    username: string;
    email?: string;
    password: string;
    firstName?: string;
    lastName?: string;
  }): Promise<User>;
  updateUser(id: number, updates: Partial<User>): Promise<User | undefined>;

  // Trading settings
  getUserTradingSettings(userId: number): Promise<TradingSettings | undefined>;
  createOrUpdateTradingSettings(userId: number, settings: Partial<TradingSettings>): Promise<TradingSettings>;

  // Trading strategies
  getUserStrategies(userId: number): Promise<TradingStrategy[]>;
  createStrategy(userId: number, strategy: Omit<InsertTradingStrategy, 'userId'>): Promise<TradingStrategy>;
  updateStrategy(strategyId: number, userId: number, updates: Partial<TradingStrategy>): Promise<TradingStrategy | undefined>;
  deleteStrategy(strategyId: number, userId: number): Promise<boolean>;

  // Exchange API keys
  saveExchangeCredentials(userId: number, exchange: string, apiKey: string, apiSecret: string): Promise<void>;
  getExchangeCredentials(userId: number, exchange: string): Promise<{ apiKey: string; apiSecret: string } | undefined>;

  // System alerts
  getUserAlerts(userId: number, limit?: number): Promise<any[]>;
  markAlertAsRead(alertId: number, userId: number): Promise<boolean>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    try {
      const [user] = await db.select().from(users).where(eq(users.id, id));
      return user || undefined;
    } catch (error) {
      console.error('[STORAGE] Error getting user:', error);
      return undefined;
    }
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    try {
      const [user] = await db.select().from(users).where(eq(users.username, username));
      return user || undefined;
    } catch (error) {
      console.error('[STORAGE] Error getting user by username:', error);
      return undefined;
    }
  }

  async createUser(userData: {
    username: string;
    email?: string;
    password: string;
    firstName?: string;
    lastName?: string;
  }): Promise<User> {
    try {
      const hashedPassword = await authService.hashPassword(userData.password);
      
      const [user] = await db
        .insert(users)
        .values({
          username: userData.username,
          email: userData.email,
          passwordHash: hashedPassword,
          firstName: userData.firstName,
          lastName: userData.lastName,
          role: 'user',
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date()
        })
        .returning();

      // Create default trading settings
      await this.createOrUpdateTradingSettings(user.id, {});

      return user;
    } catch (error) {
      console.error('[STORAGE] Error creating user:', error);
      throw new Error('Failed to create user');
    }
  }

  async updateUser(id: number, updates: Partial<User>): Promise<User | undefined> {
    try {
      const [user] = await db
        .update(users)
        .set({ ...updates, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning();

      return user || undefined;
    } catch (error) {
      console.error('[STORAGE] Error updating user:', error);
      return undefined;
    }
  }

  async getUserTradingSettings(userId: number): Promise<TradingSettings | undefined> {
    try {
      const [settings] = await db
        .select()
        .from(tradingSettings)
        .where(eq(tradingSettings.userId, userId));

      return settings || undefined;
    } catch (error) {
      console.error('[STORAGE] Error getting trading settings:', error);
      return undefined;
    }
  }

  async createOrUpdateTradingSettings(
    userId: number, 
    settingsData: Partial<TradingSettings>
  ): Promise<TradingSettings> {
    try {
      const existingSettings = await this.getUserTradingSettings(userId);

      if (existingSettings) {
        // Update existing settings
        const [settings] = await db
          .update(tradingSettings)
          .set({
            ...settingsData,
            updatedAt: new Date()
          })
          .where(eq(tradingSettings.userId, userId))
          .returning();

        return settings;
      } else {
        // Create new settings with defaults
        const defaultSettings = {
          userId,
          entryPremiumRate: '2.5',
          exitPremiumRate: '1.0',
          stopLossRate: '-1.5',
          maxPositions: 5,
          isAutoTrading: false,
          maxInvestmentAmount: '10000000',
          kimchiEntryRate: '1.1',
          kimchiExitRate: '1.5',
          kimchiToleranceRate: '0.1',
          binanceLeverage: 3,
          upbitEntryAmount: '10000000',
          dailyLossLimit: '500000',
          maxPositionSize: '2000000',
          createdAt: new Date(),
          updatedAt: new Date(),
          ...settingsData
        };

        const [settings] = await db
          .insert(tradingSettings)
          .values(defaultSettings)
          .returning();

        return settings;
      }
    } catch (error) {
      console.error('[STORAGE] Error creating/updating trading settings:', error);
      throw new Error('Failed to save trading settings');
    }
  }

  async getUserStrategies(userId: number): Promise<TradingStrategy[]> {
    try {
      return await db
        .select()
        .from(tradingStrategies)
        .where(eq(tradingStrategies.userId, userId))
        .orderBy(desc(tradingStrategies.createdAt));
    } catch (error) {
      console.error('[STORAGE] Error getting user strategies:', error);
      return [];
    }
  }

  async createStrategy(
    userId: number, 
    strategy: Omit<InsertTradingStrategy, 'userId'>
  ): Promise<TradingStrategy> {
    try {
      const [newStrategy] = await db
        .insert(tradingStrategies)
        .values({
          ...strategy,
          userId,
          createdAt: new Date(),
          updatedAt: new Date()
        })
        .returning();

      return newStrategy;
    } catch (error) {
      console.error('[STORAGE] Error creating strategy:', error);
      throw new Error('Failed to create strategy');
    }
  }

  async updateStrategy(
    strategyId: number, 
    userId: number, 
    updates: Partial<TradingStrategy>
  ): Promise<TradingStrategy | undefined> {
    try {
      const [strategy] = await db
        .update(tradingStrategies)
        .set({
          ...updates,
          updatedAt: new Date()
        })
        .where(and(
          eq(tradingStrategies.id, strategyId),
          eq(tradingStrategies.userId, userId)
        ))
        .returning();

      return strategy || undefined;
    } catch (error) {
      console.error('[STORAGE] Error updating strategy:', error);
      return undefined;
    }
  }

  async deleteStrategy(strategyId: number, userId: number): Promise<boolean> {
    try {
      const result = await db
        .delete(tradingStrategies)
        .where(and(
          eq(tradingStrategies.id, strategyId),
          eq(tradingStrategies.userId, userId)
        ));

      return true;
    } catch (error) {
      console.error('[STORAGE] Error deleting strategy:', error);
      return false;
    }
  }

  async saveExchangeCredentials(
    userId: number, 
    exchange: string, 
    apiKey: string, 
    apiSecret: string
  ): Promise<void> {
    try {
      // Encrypt credentials before storing
      const encryptedApiKey = encryptionService.encrypt(apiKey);
      const encryptedApiSecret = encryptionService.encrypt(apiSecret);

      // Check if credentials already exist
      const [existing] = await db
        .select()
        .from(exchanges)
        .where(and(
          eq(exchanges.userId, userId),
          eq(exchanges.exchange, exchange)
        ));

      if (existing) {
        // Update existing credentials
        await db
          .update(exchanges)
          .set({
            apiKey: encryptedApiKey,
            apiSecret: encryptedApiSecret,
            isActive: true,
            updatedAt: new Date()
          })
          .where(eq(exchanges.id, existing.id));
      } else {
        // Create new credentials
        await db
          .insert(exchanges)
          .values({
            userId,
            exchange,
            apiKey: encryptedApiKey,
            apiSecret: encryptedApiSecret,
            isActive: true,
            createdAt: new Date(),
            updatedAt: new Date()
          });
      }
    } catch (error) {
      console.error('[STORAGE] Error saving exchange credentials:', error);
      throw new Error('Failed to save exchange credentials');
    }
  }

  async getExchangeCredentials(
    userId: number, 
    exchange: string
  ): Promise<{ apiKey: string; apiSecret: string } | undefined> {
    try {
      const [credentials] = await db
        .select()
        .from(exchanges)
        .where(and(
          eq(exchanges.userId, userId),
          eq(exchanges.exchange, exchange),
          eq(exchanges.isActive, true)
        ));

      if (!credentials) {
        return undefined;
      }

      // Decrypt credentials
      const apiKey = encryptionService.decrypt(credentials.apiKey);
      const apiSecret = encryptionService.decrypt(credentials.apiSecret);

      return { apiKey, apiSecret };
    } catch (error) {
      console.error('[STORAGE] Error getting exchange credentials:', error);
      return undefined;
    }
  }

  async getUserAlerts(userId: number, limit: number = 50): Promise<any[]> {
    try {
      return await db
        .select()
        .from(systemAlerts)
        .where(eq(systemAlerts.userId, userId))
        .orderBy(desc(systemAlerts.createdAt))
        .limit(limit);
    } catch (error) {
      console.error('[STORAGE] Error getting user alerts:', error);
      return [];
    }
  }

  async markAlertAsRead(alertId: number, userId: number): Promise<boolean> {
    try {
      await db
        .update(systemAlerts)
        .set({ isRead: true })
        .where(and(
          eq(systemAlerts.id, alertId),
          eq(systemAlerts.userId, userId)
        ));

      return true;
    } catch (error) {
      console.error('[STORAGE] Error marking alert as read:', error);
      return false;
    }
  }
}

export const storage = new DatabaseStorage();