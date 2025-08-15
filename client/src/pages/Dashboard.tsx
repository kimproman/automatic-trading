import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import LoadingSpinner from '@/components/LoadingSpinner';
import { formatNumber, formatPercentage, formatCurrency } from '@/lib/utils';
import { TrendingUp, TrendingDown, Activity, Zap } from 'lucide-react';

interface KimchiData {
  symbol: string;
  upbitPrice: number;
  binancePrice: number;
  binancePriceKRW: number;
  premiumRate: number;
  exchangeRate: number;
  timestamp: string;
}

interface SystemStatus {
  upbitConnected: boolean;
  binanceConnected: boolean;
  exchangeRateConnected: boolean;
  lastUpdate: string;
}

export default function Dashboard() {
  const [kimchiData, setKimchiData] = useState<KimchiData[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
    upbitConnected: false,
    binanceConnected: false,
    exchangeRateConnected: false,
    lastUpdate: '',
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // WebSocket connection for real-time data
    const ws = new WebSocket(`ws://localhost:5000/ws`);
    
    ws.onopen = () => {
      console.log('김프 데이터 WebSocket 연결됨');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'kimchi-update') {
          setKimchiData(data.data);
          setIsLoading(false);
        } else if (data.type === 'system-status') {
          setSystemStatus(data.status);
        }
      } catch (error) {
        console.error('WebSocket 데이터 파싱 오류:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket 오류:', error);
      setIsLoading(false);
    };

    ws.onclose = () => {
      console.log('김프 데이터 WebSocket 연결 해제');
    };

    // Cleanup
    return () => {
      ws.close();
    };
  }, []);

  const getPremiumColor = (premium: number) => {
    if (premium > 1.0) return 'text-green-600 dark:text-green-400';
    if (premium > 0.5) return 'text-blue-600 dark:text-blue-400';
    if (premium < -0.5) return 'text-red-600 dark:text-red-400';
    return 'text-muted-foreground';
  };

  const getPremiumIcon = (premium: number) => {
    if (premium > 0.5) return <TrendingUp className="h-4 w-4" />;
    if (premium < -0.5) return <TrendingDown className="h-4 w-4" />;
    return <Activity className="h-4 w-4" />;
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <LoadingSpinner size="large" />
            <p className="mt-4 text-muted-foreground">
              실시간 김치프리미엄 데이터를 가져오는 중...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col space-y-2">
        <h1 className="text-3xl font-bold" data-testid="page-title">
          김치프리미엄 대시보드
        </h1>
        <p className="text-muted-foreground">
          업비트와 바이낸스 선물거래소 간의 실시간 가격 차이를 모니터링합니다
        </p>
      </div>

      {/* System Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Zap className="h-5 w-5" />
            <span>시스템 상태</span>
          </CardTitle>
          <CardDescription>
            거래소 연결 상태 및 마지막 업데이트 시간
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="flex items-center space-x-2">
              <Badge 
                variant={systemStatus.upbitConnected ? "default" : "destructive"}
                data-testid="status-upbit"
              >
                업비트 {systemStatus.upbitConnected ? '연결됨' : '연결 해제'}
              </Badge>
            </div>
            <div className="flex items-center space-x-2">
              <Badge 
                variant={systemStatus.binanceConnected ? "default" : "destructive"}
                data-testid="status-binance"
              >
                바이낸스 {systemStatus.binanceConnected ? '연결됨' : '연결 해제'}
              </Badge>
            </div>
            <div className="flex items-center space-x-2">
              <Badge 
                variant={systemStatus.exchangeRateConnected ? "default" : "destructive"}
                data-testid="status-exchange-rate"
              >
                환율 API {systemStatus.exchangeRateConnected ? '연결됨' : '연결 해제'}
              </Badge>
            </div>
          </div>
          {systemStatus.lastUpdate && (
            <p className="text-xs text-muted-foreground mt-2">
              마지막 업데이트: {new Date(systemStatus.lastUpdate).toLocaleString('ko-KR')}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Kimchi Premium Data */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {kimchiData.map((coin) => (
          <Card key={coin.symbol} className="hover:shadow-md transition-shadow">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between">
                <span className="text-lg font-bold">{coin.symbol}/KRW</span>
                <div className={`flex items-center space-x-1 ${getPremiumColor(coin.premiumRate)}`}>
                  {getPremiumIcon(coin.premiumRate)}
                  <span className="font-bold" data-testid={`premium-${coin.symbol.toLowerCase()}`}>
                    {formatPercentage(coin.premiumRate)}
                  </span>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">업비트</span>
                  <span className="font-medium" data-testid={`upbit-price-${coin.symbol.toLowerCase()}`}>
                    {formatCurrency(coin.upbitPrice)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">바이낸스 (USD)</span>
                  <span className="font-medium">
                    ${formatNumber(coin.binancePrice)}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">바이낸스 (KRW)</span>
                  <span className="font-medium" data-testid={`binance-price-krw-${coin.symbol.toLowerCase()}`}>
                    {formatCurrency(coin.binancePriceKRW)}
                  </span>
                </div>
              </div>
              
              <div className="pt-2 border-t">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">USD/KRW</span>
                  <span className="font-medium">
                    {formatNumber(coin.exchangeRate, 2)}원
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t">
                <div className="text-xs text-muted-foreground">
                  업데이트: {new Date(coin.timestamp).toLocaleTimeString('ko-KR')}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {kimchiData.length === 0 && (
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <Activity className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">데이터를 기다리는 중...</h3>
              <p className="text-muted-foreground">
                실시간 김치프리미엄 데이터가 곧 표시됩니다.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}