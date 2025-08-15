import { exchangeRateService, upbitService, cryptoCompareService, binanceService } from './exchange-service.js';
import { db } from '../db.js';
import { kimchiPremiums } from '../../shared/schema.js';

export interface KimchiData {
  symbol: string;
  upbitPrice: number;
  binancePrice: number;
  exchangeRate: number;
  binancePriceKRW: number;
  premiumRate: number;
  premiumAmount: number;
  timestamp: Date;
  isPositive: boolean;
}

export interface CryptocurrencyConfig {
  symbol: string;
  upbitMarket: string;
  binanceSymbol?: string;
  name: string;
  priority: number;
}

export class KimchiCalculationService {
  private static instance: KimchiCalculationService;
  private readonly supportedCrypto: CryptocurrencyConfig[] = [
    { symbol: 'BTC', upbitMarket: 'KRW-BTC', binanceSymbol: 'BTCUSDT', name: 'Bitcoin', priority: 1 },
    { symbol: 'ETH', upbitMarket: 'KRW-ETH', binanceSymbol: 'ETHUSDT', name: 'Ethereum', priority: 2 },
    { symbol: 'XRP', upbitMarket: 'KRW-XRP', binanceSymbol: 'XRPUSDT', name: 'Ripple', priority: 3 },
    { symbol: 'ADA', upbitMarket: 'KRW-ADA', binanceSymbol: 'ADAUSDT', name: 'Cardano', priority: 4 },
    { symbol: 'DOT', upbitMarket: 'KRW-DOT', binanceSymbol: 'DOTUSDT', name: 'Polkadot', priority: 5 },
  ];

  private constructor() {}

  public static getInstance(): KimchiCalculationService {
    if (!KimchiCalculationService.instance) {
      KimchiCalculationService.instance = new KimchiCalculationService();
    }
    return KimchiCalculationService.instance;
  }

  async calculateKimchiPremium(symbol: string): Promise<KimchiData | null> {
    try {
      const config = this.supportedCrypto.find(c => c.symbol === symbol);
      if (!config) {
        console.error(`[KIMCHI] Unsupported cryptocurrency: ${symbol}`);
        return null;
      }

      // Get current exchange rate
      const exchangeRate = await exchangeRateService.getCurrentRate();

      // Get Upbit price (Korean exchange)
      const upbitPrice = await upbitService.getCurrentPrice(config.upbitMarket);
      if (!upbitPrice) {
        console.error(`[KIMCHI] Failed to get Upbit price for ${symbol}`);
        return null;
      }

      // Get international price (Binance or CryptoCompare)
      let binancePrice: number | null = null;

      // Try Binance first (if available)
      if (config.binanceSymbol) {
        binancePrice = await binanceService.getCurrentPrice(config.binanceSymbol);
      }

      // Fallback to CryptoCompare if Binance fails (region restrictions)
      if (!binancePrice) {
        console.log(`📈 ${symbol} 대체 가격 API 시도 중...`);
        binancePrice = await cryptoCompareService.getCurrentPrice(symbol);
      }

      if (!binancePrice) {
        console.error(`[KIMCHI] Failed to get international price for ${symbol}`);
        return null;
      }

      // Calculate kimchi premium
      const binancePriceKRW = binancePrice * exchangeRate;
      const premiumAmount = upbitPrice - binancePriceKRW;
      const premiumRate = (premiumAmount / binancePriceKRW) * 100;

      const kimchiData: KimchiData = {
        symbol,
        upbitPrice,
        binancePrice,
        exchangeRate,
        binancePriceKRW,
        premiumRate,
        premiumAmount,
        timestamp: new Date(),
        isPositive: premiumRate > 0
      };

      // Log calculation details for debugging
      console.log(`${symbol} 김프율 계산 (구글 파이낸스 환율):`, {
        '업비트가격': `${upbitPrice.toLocaleString()}원`,
        '바이낸스선물가격USD': `$${binancePrice.toLocaleString()}`,
        '구글파이낸스환율': `${exchangeRate}원`,
        '바이낸스선물가격KRW': `${binancePriceKRW.toLocaleString()}원`,
        '김프율': `${premiumRate.toFixed(3)}%`
      });

      return kimchiData;
    } catch (error) {
      console.error(`[KIMCHI] Error calculating kimchi premium for ${symbol}:`, error);
      return null;
    }
  }

  async calculateAllKimchiPremiums(): Promise<KimchiData[]> {
    const results: KimchiData[] = [];
    
    // Calculate premiums for all supported cryptocurrencies
    for (const config of this.supportedCrypto) {
      const kimchiData = await this.calculateKimchiPremium(config.symbol);
      if (kimchiData) {
        results.push(kimchiData);
      }
      
      // Add small delay to respect API rate limits
      await this.delay(200);
    }

    return results;
  }

  async saveKimchiData(kimchiData: KimchiData[]): Promise<void> {
    try {
      if (kimchiData.length === 0) return;

      const insertData = kimchiData.map(data => ({
        symbol: data.symbol,
        upbitPrice: data.upbitPrice.toString(),
        binancePrice: data.binancePrice.toString(),
        exchangeRate: data.exchangeRate.toString(),
        premiumRate: data.premiumRate.toString(),
        premiumAmount: data.premiumAmount.toString(),
        timestamp: data.timestamp
      }));

      await db.insert(kimchiPremiums).values(insertData);
      console.log(`[KIMCHI] Saved ${kimchiData.length} kimchi premium records to database`);
    } catch (error) {
      console.error('[KIMCHI] Error saving kimchi data to database:', error);
    }
  }

  async getHistoricalKimchiData(
    symbol: string, 
    hours: number = 24
  ): Promise<KimchiData[]> {
    try {
      const cutoffTime = new Date();
      cutoffTime.setHours(cutoffTime.getHours() - hours);

      const results = await db
        .select()
        .from(kimchiPremiums)
        .where(sql`symbol = ${symbol} AND timestamp >= ${cutoffTime}`)
        .orderBy(sql`timestamp DESC`)
        .limit(1000);

      return results.map(row => ({
        symbol: row.symbol,
        upbitPrice: parseFloat(row.upbitPrice),
        binancePrice: parseFloat(row.binancePrice),
        exchangeRate: parseFloat(row.exchangeRate),
        binancePriceKRW: parseFloat(row.binancePrice) * parseFloat(row.exchangeRate),
        premiumRate: parseFloat(row.premiumRate),
        premiumAmount: parseFloat(row.premiumAmount),
        timestamp: row.timestamp,
        isPositive: parseFloat(row.premiumRate) > 0
      }));
    } catch (error) {
      console.error(`[KIMCHI] Error fetching historical data for ${symbol}:`, error);
      return [];
    }
  }

  getSupportedCryptocurrencies(): CryptocurrencyConfig[] {
    return this.supportedCrypto;
  }

  /**
   * Check if kimchi premium meets trading criteria
   */
  shouldEnterTrade(
    kimchiData: KimchiData, 
    entryThreshold: number, 
    tolerance: number = 0.1
  ): boolean {
    // For positive kimchi (Korean premium)
    if (kimchiData.isPositive) {
      return kimchiData.premiumRate >= (entryThreshold - tolerance) && 
             kimchiData.premiumRate <= (entryThreshold + tolerance);
    }
    
    // For negative kimchi (International premium)
    return Math.abs(kimchiData.premiumRate) >= (Math.abs(entryThreshold) - tolerance) && 
           Math.abs(kimchiData.premiumRate) <= (Math.abs(entryThreshold) + tolerance);
  }

  /**
   * Check if position should be closed
   */
  shouldExitTrade(
    kimchiData: KimchiData, 
    exitThreshold: number, 
    tolerance: number = 0.1
  ): boolean {
    // For positive kimchi positions
    if (kimchiData.isPositive) {
      return kimchiData.premiumRate >= (exitThreshold - tolerance) && 
             kimchiData.premiumRate <= (exitThreshold + tolerance);
    }
    
    // For negative kimchi positions
    return Math.abs(kimchiData.premiumRate) <= (Math.abs(exitThreshold) + tolerance);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const kimchiService = KimchiCalculationService.getInstance();