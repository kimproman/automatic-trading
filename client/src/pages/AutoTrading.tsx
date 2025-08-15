import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, handleApiResponse } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';
import { formatCurrency, formatPercentage } from '@/lib/utils';
import { Bot, Play, Square, Settings, Activity, AlertTriangle } from 'lucide-react';

interface TradingStrategy {
  id: string;
  symbol: string;
  entryThreshold: number;
  exitThreshold: number;
  investmentAmount: number;
  leverage: number;
  isEnabled: boolean;
  isRunning: boolean;
}

interface Position {
  id: string;
  symbol: string;
  entryPrice: number;
  currentPrice: number;
  amount: number;
  leverage: number;
  pnl: number;
  pnlPercentage: number;
  status: 'active' | 'closed';
  createdAt: string;
}

export default function AutoTrading() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [selectedStrategy, setSelectedStrategy] = useState<TradingStrategy | null>(null);

  // Fetch trading strategies
  const { data: strategies = [], isLoading: strategiesLoading } = useQuery({
    queryKey: ['/api/trading/strategies'],
    queryFn: async () => {
      const response = await apiRequest('/api/trading/strategies');
      return handleApiResponse(response);
    },
  });

  // Fetch active positions
  const { data: positions = [], isLoading: positionsLoading } = useQuery({
    queryKey: ['/api/trading/positions'],
    queryFn: async () => {
      const response = await apiRequest('/api/trading/positions');
      return handleApiResponse(response);
    },
    refetchInterval: 5000, // Update every 5 seconds
  });

  // Start/Stop trading mutation
  const toggleTradingMutation = useMutation({
    mutationFn: async ({ strategyId, action }: { strategyId: string; action: 'start' | 'stop' }) => {
      const response = await apiRequest(`/api/trading/strategies/${strategyId}/${action}`, {
        method: 'POST',
      });
      return handleApiResponse(response);
    },
    onSuccess: (_, { action }) => {
      toast({
        title: action === 'start' ? '자동매매 시작' : '자동매매 중지',
        description: `자동매매가 ${action === 'start' ? '시작' : '중지'}되었습니다.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/trading/strategies'] });
      queryClient.invalidateQueries({ queryKey: ['/api/trading/positions'] });
    },
    onError: (error) => {
      toast({
        title: '오류',
        description: `자동매매 제어 중 오류가 발생했습니다: ${error.message}`,
        variant: 'destructive',
      });
    },
  });

  // Update strategy mutation
  const updateStrategyMutation = useMutation({
    mutationFn: async (strategy: TradingStrategy) => {
      const response = await apiRequest(`/api/trading/strategies/${strategy.id}`, {
        method: 'PUT',
        body: JSON.stringify(strategy),
      });
      return handleApiResponse(response);
    },
    onSuccess: () => {
      toast({
        title: '전략 업데이트',
        description: '거래 전략이 성공적으로 업데이트되었습니다.',
      });
      queryClient.invalidateQueries({ queryKey: ['/api/trading/strategies'] });
      setSelectedStrategy(null);
    },
    onError: (error) => {
      toast({
        title: '오류',
        description: `전략 업데이트 중 오류가 발생했습니다: ${error.message}`,
        variant: 'destructive',
      });
    },
  });

  const handleStrategySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedStrategy) {
      updateStrategyMutation.mutate(selectedStrategy);
    }
  };

  const handleToggleTrading = (strategyId: string, isRunning: boolean) => {
    const action = isRunning ? 'stop' : 'start';
    toggleTradingMutation.mutate({ strategyId, action });
  };

  if (strategiesLoading) {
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
          <Bot className="h-8 w-8" />
          <span>자동매매</span>
        </h1>
        <p className="text-muted-foreground">
          김치프리미엄 기반 자동매매 전략을 설정하고 관리합니다
        </p>
      </div>

      {/* Active Positions */}
      {positions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Activity className="h-5 w-5" />
              <span>활성 포지션</span>
            </CardTitle>
            <CardDescription>
              현재 활성화된 거래 포지션입니다
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {positions.map((position: Position) => (
                <div
                  key={position.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex items-center space-x-4">
                    <Badge variant="default">{position.symbol}</Badge>
                    <div>
                      <div className="font-medium">
                        진입가: {formatCurrency(position.entryPrice)}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        수량: {position.amount} | 레버리지: {position.leverage}x
                      </div>
                    </div>
                  </div>
                  
                  <div className="text-right">
                    <div className={`font-bold ${
                      position.pnl > 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {position.pnl > 0 ? '+' : ''}{formatCurrency(position.pnl)}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {formatPercentage(position.pnlPercentage)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Trading Strategies */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Strategy List */}
        <Card>
          <CardHeader>
            <CardTitle>거래 전략</CardTitle>
            <CardDescription>
              현재 설정된 자동매매 전략 목록
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {strategies.map((strategy: TradingStrategy) => (
                <div
                  key={strategy.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex items-center space-x-4">
                    <Badge variant="default">{strategy.symbol}</Badge>
                    <div>
                      <div className="font-medium">
                        진입: {formatPercentage(strategy.entryThreshold)} | 
                        청산: {formatPercentage(strategy.exitThreshold)}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        투자금: {formatCurrency(strategy.investmentAmount)} | 
                        레버리지: {strategy.leverage}x
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Badge
                      variant={strategy.isRunning ? 'default' : 'secondary'}
                      data-testid={`strategy-status-${strategy.symbol.toLowerCase()}`}
                    >
                      {strategy.isRunning ? '실행 중' : '중지됨'}
                    </Badge>
                    
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedStrategy(strategy)}
                      data-testid={`button-edit-${strategy.symbol.toLowerCase()}`}
                    >
                      <Settings className="h-4 w-4" />
                    </Button>
                    
                    <Button
                      variant={strategy.isRunning ? 'destructive' : 'default'}
                      size="sm"
                      onClick={() => handleToggleTrading(strategy.id, strategy.isRunning)}
                      disabled={toggleTradingMutation.isPending}
                      data-testid={`button-toggle-${strategy.symbol.toLowerCase()}`}
                    >
                      {strategy.isRunning ? (
                        <Square className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
              
              {strategies.length === 0 && (
                <div className="text-center py-8">
                  <AlertTriangle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-semibold mb-2">전략이 없습니다</h3>
                  <p className="text-muted-foreground">
                    새로운 자동매매 전략을 생성해주세요.
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Strategy Configuration */}
        {selectedStrategy && (
          <Card>
            <CardHeader>
              <CardTitle>전략 설정</CardTitle>
              <CardDescription>
                {selectedStrategy.symbol} 거래 전략 설정
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleStrategySubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="entryThreshold">진입 김프율 (%)</Label>
                    <Input
                      id="entryThreshold"
                      type="number"
                      step="0.1"
                      value={selectedStrategy.entryThreshold}
                      onChange={(e) =>
                        setSelectedStrategy({
                          ...selectedStrategy,
                          entryThreshold: parseFloat(e.target.value),
                        })
                      }
                      data-testid="input-entry-threshold"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="exitThreshold">청산 김프율 (%)</Label>
                    <Input
                      id="exitThreshold"
                      type="number"
                      step="0.1"
                      value={selectedStrategy.exitThreshold}
                      onChange={(e) =>
                        setSelectedStrategy({
                          ...selectedStrategy,
                          exitThreshold: parseFloat(e.target.value),
                        })
                      }
                      data-testid="input-exit-threshold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="investmentAmount">투자 금액 (원)</Label>
                    <Input
                      id="investmentAmount"
                      type="number"
                      value={selectedStrategy.investmentAmount}
                      onChange={(e) =>
                        setSelectedStrategy({
                          ...selectedStrategy,
                          investmentAmount: parseInt(e.target.value),
                        })
                      }
                      data-testid="input-investment-amount"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="leverage">레버리지</Label>
                    <Input
                      id="leverage"
                      type="number"
                      min="1"
                      max="10"
                      value={selectedStrategy.leverage}
                      onChange={(e) =>
                        setSelectedStrategy({
                          ...selectedStrategy,
                          leverage: parseInt(e.target.value),
                        })
                      }
                      data-testid="input-leverage"
                    />
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <Switch
                    id="isEnabled"
                    checked={selectedStrategy.isEnabled}
                    onCheckedChange={(checked) =>
                      setSelectedStrategy({
                        ...selectedStrategy,
                        isEnabled: checked,
                      })
                    }
                  />
                  <Label htmlFor="isEnabled">전략 활성화</Label>
                </div>

                <div className="flex space-x-2">
                  <Button
                    type="submit"
                    disabled={updateStrategyMutation.isPending}
                    data-testid="button-save-strategy"
                  >
                    {updateStrategyMutation.isPending ? (
                      <>
                        <LoadingSpinner size="small" className="mr-2" />
                        저장 중...
                      </>
                    ) : (
                      '저장'
                    )}
                  </Button>
                  
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedStrategy(null)}
                    data-testid="button-cancel-edit"
                  >
                    취소
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Warning Alert */}
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          자동매매는 투자 위험을 수반합니다. 
          설정된 전략에 따라 실제 자금으로 거래가 진행되므로 신중하게 설정해주세요.
        </AlertDescription>
      </Alert>
    </div>
  );
}