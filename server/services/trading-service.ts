import { db } from '../db.js';
import { positions, trades, tradingStrategies, systemAlerts, tradingSettings } from '../../shared/schema.js';
import { kimchiService, type KimchiData } from './kimchi-service.js';
import { eq, and, sql } from 'drizzle-orm';

export interface TradingStrategy {
  id: number;
  userId: number;
  name: string;
  symbol: string;
  entryRate: number;
  exitRate: number;
  tolerance: number;
  leverage: number;
  investmentAmount: number;
  isActive: boolean;
  isAutoTrading: boolean;
}

export interface TradingPosition {
  id?: number;
  userId: number;
  strategyId?: number;
  symbol: string;
  type: string;
  status: string;
  side: string;
  entryPrice: number;
  quantity: number;
  entryPremiumRate: number;
  currentPrice?: number;
  currentPremiumRate?: number;
  exitPrice?: number;
  exitPremiumRate?: number;
  unrealizedPnL?: number;
  realizedPnL?: number;
  upbitOrderId?: string;
  binanceOrderId?: string;
  entryTime: Date;
  exitTime?: Date;
}

export class AutoTradingService {
  private static instance: AutoTradingService;
  private isRunning = false;
  private tradingIntervals = new Map<number, NodeJS.Timeout>();
  private readonly checkInterval = 3000; // 3 seconds

  private constructor() {}

  public static getInstance(): AutoTradingService {
    if (!AutoTradingService.instance) {
      AutoTradingService.instance = new AutoTradingService();
    }
    return AutoTradingService.instance;
  }

  async startAutoTrading(userId: number): Promise<boolean> {
    try {
      if (this.tradingIntervals.has(userId)) {
        console.log(`[TRADING] User ${userId} auto trading already running`);
        return false;
      }

      // Get user's active strategies
      const strategies = await this.getUserActiveStrategies(userId);
      if (strategies.length === 0) {
        console.log(`[TRADING] No active strategies found for user ${userId}`);
        return false;
      }

      // Start trading loop for this user
      const interval = setInterval(async () => {
        await this.processTradingSignals(userId, strategies);
      }, this.checkInterval);

      this.tradingIntervals.set(userId, interval);
      this.isRunning = true;

      await this.createSystemAlert(userId, 'info', 'Auto Trading Started', 
        `Automated trading started with ${strategies.length} active strategies`);

      console.log(`✅ [TRADING] Auto trading started for user ${userId} with ${strategies.length} strategies`);
      return true;
    } catch (error) {
      console.error('[TRADING] Error starting auto trading:', error);
      return false;
    }
  }

  async stopAutoTrading(userId: number): Promise<boolean> {
    try {
      const interval = this.tradingIntervals.get(userId);
      if (interval) {
        clearInterval(interval);
        this.tradingIntervals.delete(userId);
        
        await this.createSystemAlert(userId, 'info', 'Auto Trading Stopped', 
          'Automated trading has been stopped by user');

        console.log(`🛑 [TRADING] Auto trading stopped for user ${userId}`);
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('[TRADING] Error stopping auto trading:', error);
      return false;
    }
  }

  private async processTradingSignals(userId: number, strategies: TradingStrategy[]): Promise<void> {
    try {
      // Get current kimchi premiums for all symbols
      const allKimchiData = await kimchiService.calculateAllKimchiPremiums();
      
      for (const strategy of strategies) {
        if (!strategy.isActive || !strategy.isAutoTrading) continue;

        const kimchiData = allKimchiData.find(k => k.symbol === strategy.symbol);
        if (!kimchiData) continue;

        // Check for entry opportunities
        await this.checkEntrySignals(userId, strategy, kimchiData);
        
        // Check for exit opportunities
        await this.checkExitSignals(userId, strategy, kimchiData);
      }
    } catch (error) {
      console.error('[TRADING] Error processing trading signals:', error);
    }
  }

  private async checkEntrySignals(
    userId: number, 
    strategy: TradingStrategy, 
    kimchiData: KimchiData
  ): Promise<void> {
    try {
      // Check if user already has open positions for this strategy
      const existingPositions = await db
        .select()
        .from(positions)
        .where(and(
          eq(positions.userId, userId),
          eq(positions.strategyId, strategy.id),
          eq(positions.status, 'open')
        ));

      if (existingPositions.length > 0) {
        return; // Already have position
      }

      // Check if kimchi premium meets entry criteria
      const shouldEnter = kimchiService.shouldEnterTrade(
        kimchiData, 
        strategy.entryRate, 
        strategy.tolerance
      );

      if (shouldEnter) {
        await this.executeEntry(userId, strategy, kimchiData);
      }
    } catch (error) {
      console.error('[TRADING] Error checking entry signals:', error);
    }
  }

  private async checkExitSignals(
    userId: number, 
    strategy: TradingStrategy, 
    kimchiData: KimchiData
  ): Promise<void> {
    try {
      // Get open positions for this strategy
      const openPositions = await db
        .select()
        .from(positions)
        .where(and(
          eq(positions.userId, userId),
          eq(positions.strategyId, strategy.id),
          eq(positions.status, 'open')
        ));

      for (const position of openPositions) {
        // Check if position should be closed
        const shouldExit = kimchiService.shouldExitTrade(
          kimchiData, 
          strategy.exitRate, 
          strategy.tolerance
        );

        if (shouldExit) {
          await this.executeExit(userId, strategy, kimchiData, position);
        } else {
          // Update position with current prices
          await this.updatePositionPnL(position, kimchiData);
        }
      }
    } catch (error) {
      console.error('[TRADING] Error checking exit signals:', error);
    }
  }

  private async executeEntry(
    userId: number, 
    strategy: TradingStrategy, 
    kimchiData: KimchiData
  ): Promise<void> {
    try {
      // Calculate position size
      const quantity = strategy.investmentAmount / kimchiData.upbitPrice;

      // Create position record (simulated for safety)
      const newPosition: TradingPosition = {
        userId,
        strategyId: strategy.id,
        symbol: strategy.symbol,
        type: 'kimchi_arbitrage',
        status: 'open',
        side: kimchiData.isPositive ? 'long' : 'short',
        entryPrice: kimchiData.upbitPrice,
        quantity,
        entryPremiumRate: kimchiData.premiumRate,
        currentPrice: kimchiData.upbitPrice,
        currentPremiumRate: kimchiData.premiumRate,
        unrealizedPnL: 0,
        entryTime: new Date()
      };

      const [insertedPosition] = await db.insert(positions).values(newPosition).returning();

      // Create system alert
      await this.createSystemAlert(
        userId, 
        'trade', 
        'Position Opened', 
        `${strategy.name}: Entered ${strategy.symbol} position at ${kimchiData.premiumRate.toFixed(3)}% premium`,
        { 
          strategyId: strategy.id,
          symbol: strategy.symbol,
          premiumRate: kimchiData.premiumRate,
          quantity 
        }
      );

      console.log(`📈 [TRADING] Position opened for user ${userId}: ${strategy.symbol} at ${kimchiData.premiumRate.toFixed(3)}%`);
    } catch (error) {
      console.error('[TRADING] Error executing entry:', error);
      await this.createSystemAlert(userId, 'error', 'Entry Failed', 
        `Failed to open position for ${strategy.symbol}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async executeExit(
    userId: number, 
    strategy: TradingStrategy, 
    kimchiData: KimchiData, 
    position: any
  ): Promise<void> {
    try {
      // Calculate realized P&L
      const entryValue = position.quantity * position.entryPrice;
      const exitValue = position.quantity * kimchiData.upbitPrice;
      const realizedPnL = exitValue - entryValue;

      // Update position as closed
      await db
        .update(positions)
        .set({
          status: 'closed',
          exitPrice: kimchiData.upbitPrice,
          exitPremiumRate: kimchiData.premiumRate,
          realizedPnL: realizedPnL.toString(),
          exitTime: new Date(),
          updatedAt: new Date()
        })
        .where(eq(positions.id, position.id));

      // Update strategy performance
      await db
        .update(tradingStrategies)
        .set({
          totalTrades: sql`${tradingStrategies.totalTrades} + 1`,
          successfulTrades: realizedPnL > 0 ? sql`${tradingStrategies.successfulTrades} + 1` : sql`${tradingStrategies.successfulTrades}`,
          totalProfit: sql`${tradingStrategies.totalProfit} + ${realizedPnL.toString()}`,
          updatedAt: new Date()
        })
        .where(eq(tradingStrategies.id, strategy.id));

      // Create system alert
      await this.createSystemAlert(
        userId, 
        'trade', 
        'Position Closed', 
        `${strategy.name}: Closed ${strategy.symbol} position at ${kimchiData.premiumRate.toFixed(3)}% premium. P&L: ${realizedPnL > 0 ? '+' : ''}${realizedPnL.toLocaleString()}원`,
        { 
          strategyId: strategy.id,
          symbol: strategy.symbol,
          premiumRate: kimchiData.premiumRate,
          realizedPnL 
        }
      );

      console.log(`📉 [TRADING] Position closed for user ${userId}: ${strategy.symbol} at ${kimchiData.premiumRate.toFixed(3)}%, P&L: ${realizedPnL.toFixed(2)}원`);
    } catch (error) {
      console.error('[TRADING] Error executing exit:', error);
      await this.createSystemAlert(userId, 'error', 'Exit Failed', 
        `Failed to close position for ${strategy.symbol}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private async updatePositionPnL(position: any, kimchiData: KimchiData): Promise<void> {
    try {
      // Calculate unrealized P&L
      const entryValue = position.quantity * position.entryPrice;
      const currentValue = position.quantity * kimchiData.upbitPrice;
      const unrealizedPnL = currentValue - entryValue;

      // Update position with current data
      await db
        .update(positions)
        .set({
          currentPrice: kimchiData.upbitPrice.toString(),
          currentPremiumRate: kimchiData.premiumRate.toString(),
          unrealizedPnL: unrealizedPnL.toString(),
          updatedAt: new Date()
        })
        .where(eq(positions.id, position.id));
    } catch (error) {
      console.error('[TRADING] Error updating position P&L:', error);
    }
  }

  private async getUserActiveStrategies(userId: number): Promise<TradingStrategy[]> {
    try {
      const strategies = await db
        .select()
        .from(tradingStrategies)
        .where(and(
          eq(tradingStrategies.userId, userId),
          eq(tradingStrategies.isActive, true),
          eq(tradingStrategies.isAutoTrading, true)
        ));

      return strategies.map(s => ({
        id: s.id,
        userId: s.userId,
        name: s.name,
        symbol: s.symbol,
        entryRate: parseFloat(s.entryRate),
        exitRate: parseFloat(s.exitRate),
        tolerance: parseFloat(s.tolerance),
        leverage: s.leverage,
        investmentAmount: parseFloat(s.investmentAmount),
        isActive: s.isActive,
        isAutoTrading: s.isAutoTrading
      }));
    } catch (error) {
      console.error('[TRADING] Error getting user strategies:', error);
      return [];
    }
  }

  private async createSystemAlert(
    userId: number,
    type: string,
    title: string,
    message: string,
    data?: any
  ): Promise<void> {
    try {
      await db.insert(systemAlerts).values({
        userId,
        type,
        title,
        message,
        data: data ? JSON.stringify(data) : null,
        isRead: false,
        priority: type === 'error' ? 'high' : 'normal',
        createdAt: new Date()
      });
    } catch (error) {
      console.error('[TRADING] Error creating system alert:', error);
    }
  }

  async getUserPositions(userId: number, limit: number = 50): Promise<any[]> {
    try {
      return await db
        .select()
        .from(positions)
        .where(eq(positions.userId, userId))
        .orderBy(sql`created_at DESC`)
        .limit(limit);
    } catch (error) {
      console.error('[TRADING] Error getting user positions:', error);
      return [];
    }
  }

  async getUserOpenPositions(userId: number): Promise<any[]> {
    try {
      return await db
        .select()
        .from(positions)
        .where(and(
          eq(positions.userId, userId),
          eq(positions.status, 'open')
        ))
        .orderBy(sql`entry_time DESC`);
    } catch (error) {
      console.error('[TRADING] Error getting open positions:', error);
      return [];
    }
  }

  isUserTradingActive(userId: number): boolean {
    return this.tradingIntervals.has(userId);
  }

  // Cleanup on shutdown
  cleanup(): void {
    for (const [userId, interval] of this.tradingIntervals) {
      clearInterval(interval);
      console.log(`[TRADING] Cleaned up auto trading for user ${userId}`);
    }
    this.tradingIntervals.clear();
    this.isRunning = false;
  }
}

export const autoTradingService = AutoTradingService.getInstance();