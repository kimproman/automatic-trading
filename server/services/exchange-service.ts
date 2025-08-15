import fetch from 'node-fetch';
import { encryptionService } from '../utils/encryption.js';

// Exchange rate service with multiple fallback sources
export class ExchangeRateService {
  private static instance: ExchangeRateService;
  private currentRate: number = 1350; // Default fallback rate
  private lastUpdate: number = 0;
  private readonly updateInterval = 30000; // 30 seconds

  private constructor() {
    this.startRateUpdates();
  }

  public static getInstance(): ExchangeRateService {
    if (!ExchangeRateService.instance) {
      ExchangeRateService.instance = new ExchangeRateService();
    }
    return ExchangeRateService.instance;
  }

  async getCurrentRate(): Promise<number> {
    const now = Date.now();
    if (now - this.lastUpdate > this.updateInterval) {
      await this.updateRate();
    }
    return this.currentRate;
  }

  private async updateRate(): Promise<void> {
    try {
      // Method 1: Google Finance (most reliable for Korean server)
      const googleRate = await this.getGoogleFinanceRate();
      if (googleRate) {
        this.currentRate = googleRate;
        this.lastUpdate = Date.now();
        console.log(`🌐 Google Finance USD/KRW 환율 업데이트: ${googleRate.toFixed(2)}원`);
        return;
      }

      // Method 2: ExchangeRate-API as fallback
      const exchangeApiRate = await this.getExchangeApiRate();
      if (exchangeApiRate) {
        this.currentRate = exchangeApiRate;
        this.lastUpdate = Date.now();
        console.log(`🌐 ExchangeRate-API USD/KRW 환율 업데이트: ${exchangeApiRate.toFixed(2)}원`);
        return;
      }

      // Method 3: Alternative APIs
      const altRate = await this.getAlternativeRate();
      if (altRate) {
        this.currentRate = altRate;
        this.lastUpdate = Date.now();
        console.log(`🌐 Alternative API USD/KRW 환율 업데이트: ${altRate.toFixed(2)}원`);
        return;
      }

      console.warn('[EXCHANGE] 모든 환율 API 실패, 기존 환율 사용:', this.currentRate);
    } catch (error) {
      console.error('[EXCHANGE] 환율 업데이트 실패:', error);
    }
  }

  private async getGoogleFinanceRate(): Promise<number | null> {
    try {
      const response = await fetch(
        'https://www.google.com/finance/quote/USD-KRW',
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
          },
          timeout: 10000
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const html = await response.text();
      const match = html.match(/data-last-price="([0-9,\.]+)"/);
      
      if (match && match[1]) {
        const rate = parseFloat(match[1].replace(/,/g, ''));
        if (rate > 1000 && rate < 2000) { // Sanity check
          return rate;
        }
      }
      
      return null;
    } catch (error) {
      console.error('[EXCHANGE] Google Finance API 실패:', error);
      return null;
    }
  }

  private async getExchangeApiRate(): Promise<number | null> {
    try {
      const response = await fetch(
        'https://api.exchangerate-api.com/v4/latest/USD',
        { timeout: 10000 }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data: any = await response.json();
      const rate = data.rates?.KRW;
      
      if (rate && rate > 1000 && rate < 2000) {
        return rate;
      }
      
      return null;
    } catch (error) {
      console.error('[EXCHANGE] ExchangeRate-API 실패:', error);
      return null;
    }
  }

  private async getAlternativeRate(): Promise<number | null> {
    try {
      // Free alternative API
      const response = await fetch(
        'https://api.fxratesapi.com/latest?base=USD&symbols=KRW',
        { timeout: 10000 }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data: any = await response.json();
      const rate = data.rates?.KRW;
      
      if (rate && rate > 1000 && rate < 2000) {
        return rate;
      }
      
      return null;
    } catch (error) {
      console.error('[EXCHANGE] Alternative API 실패:', error);
      return null;
    }
  }

  private startRateUpdates(): void {
    this.updateRate(); // Initial update
    setInterval(() => {
      this.updateRate();
    }, this.updateInterval);
  }
}

// Upbit API Service (Korean Exchange)
export class UpbitService {
  private static instance: UpbitService;
  private readonly baseUrl = 'https://api.upbit.com';
  private rateLimitDelay = 100; // ms between requests

  private constructor() {}

  public static getInstance(): UpbitService {
    if (!UpbitService.instance) {
      UpbitService.instance = new UpbitService();
    }
    return UpbitService.instance;
  }

  async getCurrentPrice(market: string): Promise<number | null> {
    try {
      await this.delay(this.rateLimitDelay);
      
      const response = await fetch(
        `${this.baseUrl}/v1/ticker?markets=${market}`,
        {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'KimchiPremiumBot/1.0'
          },
          timeout: 15000
        }
      );

      if (!response.ok) {
        if (response.status === 429) {
          console.warn('[UPBIT] Rate limit hit, increasing delay');
          this.rateLimitDelay = Math.min(this.rateLimitDelay * 2, 1000);
        }
        throw new Error(`Upbit API error: ${response.status}`);
      }

      const data: any = await response.json();
      if (data && data[0] && data[0].trade_price) {
        return data[0].trade_price;
      }

      return null;
    } catch (error) {
      console.error(`[UPBIT] ${market} 가격 조회 실패:`, error);
      return null;
    }
  }

  async getMultiplePrices(markets: string[]): Promise<Record<string, number | null>> {
    const results: Record<string, number | null> = {};
    
    // Process in batches to respect rate limits
    const batchSize = 5;
    for (let i = 0; i < markets.length; i += batchSize) {
      const batch = markets.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(async (market) => {
          const price = await this.getCurrentPrice(market);
          return { market, price };
        })
      );

      batchResults.forEach(({ market, price }) => {
        results[market] = price;
      });
    }

    return results;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// CryptoCompare Service (Binance alternative for regions with restrictions)
export class CryptoCompareService {
  private static instance: CryptoCompareService;
  private readonly baseUrl = 'https://min-api.cryptocompare.com/data';
  private readonly apiKey = process.env.CRYPTOCOMPARE_API_KEY || '';

  private constructor() {}

  public static getInstance(): CryptoCompareService {
    if (!CryptoCompareService.instance) {
      CryptoCompareService.instance = new CryptoCompareService();
    }
    return CryptoCompareService.instance;
  }

  async getCurrentPrice(symbol: string): Promise<number | null> {
    try {
      const url = `${this.baseUrl}/price?fsym=${symbol}&tsyms=USD`;
      const headers: any = {
        'Accept': 'application/json',
        'User-Agent': 'KimchiPremiumBot/1.0'
      };

      if (this.apiKey) {
        headers['Authorization'] = `Apikey ${this.apiKey}`;
      }

      const response = await fetch(url, {
        headers,
        timeout: 15000
      });

      if (!response.ok) {
        throw new Error(`CryptoCompare API error: ${response.status}`);
      }

      const data: any = await response.json();
      if (data && data.USD) {
        return data.USD;
      }

      return null;
    } catch (error) {
      console.error(`[CRYPTOCOMPARE] ${symbol} 가격 조회 실패:`, error);
      return null;
    }
  }

  async getMultiplePrices(symbols: string[]): Promise<Record<string, number | null>> {
    const results: Record<string, number | null> = {};
    
    try {
      const symbolsStr = symbols.join(',');
      const url = `${this.baseUrl}/pricemulti?fsyms=${symbolsStr}&tsyms=USD`;
      const headers: any = {
        'Accept': 'application/json',
        'User-Agent': 'KimchiPremiumBot/1.0'
      };

      if (this.apiKey) {
        headers['Authorization'] = `Apikey ${this.apiKey}`;
      }

      const response = await fetch(url, {
        headers,
        timeout: 15000
      });

      if (!response.ok) {
        throw new Error(`CryptoCompare API error: ${response.status}`);
      }

      const data: any = await response.json();
      
      symbols.forEach(symbol => {
        results[symbol] = data[symbol]?.USD || null;
      });

      return results;
    } catch (error) {
      console.error('[CRYPTOCOMPARE] 다중 가격 조회 실패:', error);
      // Fallback to individual requests
      for (const symbol of symbols) {
        results[symbol] = await this.getCurrentPrice(symbol);
      }
      return results;
    }
  }
}

// Binance Futures Service (for regions without restrictions)
export class BinanceService {
  private static instance: BinanceService;
  private readonly baseUrl = 'https://fapi.binance.com';
  private rateLimitDelay = 50; // ms between requests

  private constructor() {}

  public static getInstance(): BinanceService {
    if (!BinanceService.instance) {
      BinanceService.instance = new BinanceService();
    }
    return BinanceService.instance;
  }

  async getCurrentPrice(symbol: string): Promise<number | null> {
    try {
      await this.delay(this.rateLimitDelay);
      
      const response = await fetch(
        `${this.baseUrl}/fapi/v1/ticker/price?symbol=${symbol}`,
        {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'KimchiPremiumBot/1.0'
          },
          timeout: 15000
        }
      );

      if (!response.ok) {
        if (response.status === 451) {
          console.warn('[BINANCE] 지역 제한으로 인한 451 오류');
          return null;
        }
        throw new Error(`Binance API error: ${response.status}`);
      }

      const data: any = await response.json();
      if (data && data.price) {
        return parseFloat(data.price);
      }

      return null;
    } catch (error) {
      console.error(`[BINANCE] ${symbol} 선물 가격 조회 실패:`, error);
      return null;
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const exchangeRateService = ExchangeRateService.getInstance();
export const upbitService = UpbitService.getInstance();
export const cryptoCompareService = CryptoCompareService.getInstance();
export const binanceService = BinanceService.getInstance();