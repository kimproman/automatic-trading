import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { apiRequest, handleApiResponse } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';
import { formatCurrency, formatPercentage, formatDate } from '@/lib/utils';
import { History, TrendingUp, TrendingDown, Calendar, Search } from 'lucide-react';

interface Trade {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  amount: number;
  price: number;
  pnl: number;
  pnlPercentage: number;
  status: 'COMPLETED' | 'FAILED' | 'PENDING';
  executedAt: string;
}

interface TradingSummary {
  totalTrades: number;
  totalPnl: number;
  totalPnlPercentage: number;
  winRate: number;
  bestTrade: number;
  worstTrade: number;
}

export default function TradingHistory() {
  const [dateFilter, setDateFilter] = useState('');
  const [symbolFilter, setSymbolFilter] = useState('');

  // Fetch trading history
  const { data: trades = [], isLoading: tradesLoading } = useQuery({
    queryKey: ['/api/trading/history', dateFilter, symbolFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (dateFilter) params.append('date', dateFilter);
      if (symbolFilter) params.append('symbol', symbolFilter);
      
      const response = await apiRequest(`/api/trading/history?${params}`);
      return handleApiResponse(response);
    },
  });

  // Fetch trading summary
  const { data: summary } = useQuery({
    queryKey: ['/api/trading/summary'],
    queryFn: async () => {
      const response = await apiRequest('/api/trading/summary');
      return handleApiResponse(response);
    },
  });

  const getTradeStatusColor = (status: string) => {
    switch (status) {
      case 'COMPLETED': return 'default';
      case 'FAILED': return 'destructive';
      case 'PENDING': return 'secondary';
      default: return 'outline';
    }
  };

  const getTradeTypeColor = (type: string) => {
    return type === 'BUY' ? 'text-green-600' : 'text-red-600';
  };

  if (tradesLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center min-h-[400px]">
          <LoadingSpinner size="large" />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col space-y-2">
        <h1 className="text-3xl font-bold flex items-center space-x-2">
          <History className="h-8 w-8" />
          <span>거래 내역</span>
        </h1>
        <p className="text-muted-foreground">
          자동매매 거래 내역과 수익률을 확인합니다
        </p>
      </div>

      {/* Summary Cards */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                총 거래 횟수
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="total-trades">
                {summary.totalTrades.toLocaleString()}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                총 수익률
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold flex items-center space-x-1 ${
                summary.totalPnl > 0 ? 'text-green-600' : 'text-red-600'
              }`}>
                {summary.totalPnl > 0 ? (
                  <TrendingUp className="h-5 w-5" />
                ) : (
                  <TrendingDown className="h-5 w-5" />
                )}
                <span data-testid="total-pnl">
                  {formatPercentage(summary.totalPnlPercentage)}
                </span>
              </div>
              <div className="text-sm text-muted-foreground">
                {formatCurrency(summary.totalPnl)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                승률
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" data-testid="win-rate">
                {formatPercentage(summary.winRate)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                최대 수익
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600" data-testid="best-trade">
                {formatCurrency(summary.bestTrade)}
              </div>
              <div className="text-sm text-muted-foreground">
                최대 손실: {formatCurrency(summary.worstTrade)}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Search className="h-5 w-5" />
            <span>필터</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-4">
            <div className="flex items-center space-x-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <Input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="w-auto"
                data-testid="input-date-filter"
              />
            </div>
            
            <div className="flex-1">
              <Input
                placeholder="심볼 검색 (예: BTC)"
                value={symbolFilter}
                onChange={(e) => setSymbolFilter(e.target.value)}
                data-testid="input-symbol-filter"
              />
            </div>
            
            <Button
              variant="outline"
              onClick={() => {
                setDateFilter('');
                setSymbolFilter('');
              }}
              data-testid="button-clear-filters"
            >
              초기화
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Trade History */}
      <Card>
        <CardHeader>
          <CardTitle>거래 내역</CardTitle>
          <CardDescription>
            최근 거래 내역을 시간 순서대로 표시합니다
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {trades.map((trade: Trade) => (
              <div
                key={trade.id}
                className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                data-testid={`trade-${trade.id}`}
              >
                <div className="flex items-center space-x-4">
                  <Badge variant="default">{trade.symbol}</Badge>
                  
                  <div className="flex items-center space-x-2">
                    <span className={`font-medium ${getTradeTypeColor(trade.type)}`}>
                      {trade.type === 'BUY' ? '매수' : '매도'}
                    </span>
                    <Badge variant={getTradeStatusColor(trade.status)}>
                      {trade.status === 'COMPLETED' ? '완료' :
                       trade.status === 'FAILED' ? '실패' : '대기'}
                    </Badge>
                  </div>
                  
                  <div>
                    <div className="font-medium">
                      {formatCurrency(trade.price)} × {trade.amount}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {formatDate(trade.executedAt)}
                    </div>
                  </div>
                </div>
                
                <div className="text-right">
                  <div className={`font-bold ${
                    trade.pnl > 0 ? 'text-green-600' : 
                    trade.pnl < 0 ? 'text-red-600' : 'text-muted-foreground'
                  }`}>
                    {trade.pnl !== 0 && (trade.pnl > 0 ? '+' : '')}
                    {formatCurrency(trade.pnl)}
                  </div>
                  {trade.pnlPercentage !== 0 && (
                    <div className="text-sm text-muted-foreground">
                      {formatPercentage(trade.pnlPercentage)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {trades.length === 0 && (
              <div className="text-center py-12">
                <History className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold mb-2">거래 내역이 없습니다</h3>
                <p className="text-muted-foreground">
                  자동매매를 시작하면 거래 내역이 여기에 표시됩니다.
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}