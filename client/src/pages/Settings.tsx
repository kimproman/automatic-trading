import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { apiRequest, handleApiResponse } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';
import { Settings as SettingsIcon, Key, Shield, AlertTriangle, CheckCircle } from 'lucide-react';

interface ExchangeCredentials {
  id?: string;
  exchange: 'upbit' | 'binance';
  apiKey: string;
  secretKey: string;
  isActive: boolean;
  lastTestedAt?: string;
  status?: 'connected' | 'error' | 'not_tested';
}

interface UserSettings {
  id: string;
  notificationEnabled: boolean;
  autoTradingEnabled: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  maxDailyLoss: number;
}

export default function Settings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [upbitCreds, setUpbitCreds] = useState<ExchangeCredentials>({
    exchange: 'upbit',
    apiKey: '',
    secretKey: '',
    isActive: false,
  });
  
  const [binanceCreds, setBinanceCreds] = useState<ExchangeCredentials>({
    exchange: 'binance',
    apiKey: '',
    secretKey: '',
    isActive: false,
  });

  // Fetch existing credentials
  const { data: credentials, isLoading: credsLoading, refetch: refetchCredentials } = useQuery({
    queryKey: ['/api/settings/credentials'],
    queryFn: async () => {
      const response = await apiRequest('/api/settings/credentials', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      return handleApiResponse(response);
    },
    retry: false,
  });

  // Fetch user settings
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: ['/api/settings/user'],
    queryFn: async () => {
      const response = await apiRequest('/api/settings/user', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        }
      });
      return handleApiResponse(response);
    },
    retry: false,
  });

  // 자격증명 저장 뮤테이션
  const saveCredentialsMutation = useMutation({
    mutationFn: async (data: { exchange: string; apiKey: string; secretKey: string }) => {
      const response = await apiRequest('/api/settings/credentials', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify(data)
      });
      return handleApiResponse(response);
    },
    onSuccess: () => {
      toast({
        title: "성공",
        description: "API 키가 성공적으로 저장되었습니다.",
      });
      refetchCredentials();
    },
    onError: (error: any) => {
      toast({
        title: "오류",
        description: error.message || "API 키 저장 중 오류가 발생했습니다.",
        variant: "destructive",
      });
    },
  });

  // 연결 테스트 뮤테이션
  const testConnectionMutation = useMutation({
    mutationFn: async (exchange: string) => {
      const response = await apiRequest('/api/settings/test-connection', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
        },
        body: JSON.stringify({ exchange })
      });
      return handleApiResponse(response);
    },
    onSuccess: (data) => {
      toast({
        title: data.success ? "연결 성공" : "연결 실패",
        description: data.message,
        variant: data.success ? "default" : "destructive",
      });
    },
    onError: (error: any) => {
      toast({
        title: "테스트 실패",
        description: error.message || "연결 테스트 중 오류가 발생했습니다.",
        variant: "destructive",
      });
    },
  });

  useEffect(() => {
    if (credentials && Array.isArray(credentials)) {
      const upbit = credentials.find((c: ExchangeCredentials) => c.exchange === 'upbit');
      const binance = credentials.find((c: ExchangeCredentials) => c.exchange === 'binance');
      
      if (upbit) {
        setUpbitCreds({
          ...upbit,
          apiKey: '••••••••••••••••',
          secretKey: '••••••••••••••••',
        });
      }
      
      if (binance) {
        setBinanceCreds({
          ...binance,
          apiKey: '••••••••••••••••',
          secretKey: '••••••••••••••••',
        });
      }
    }
  }, [credentials]);

  const handleSaveCredentials = (exchange: 'upbit' | 'binance') => {
    const creds = exchange === 'upbit' ? upbitCreds : binanceCreds;
    
    if (!creds.apiKey.trim() || !creds.secretKey.trim() || 
        creds.apiKey === '••••••••••••••••' || 
        creds.secretKey === '••••••••••••••••') {
      toast({
        title: "입력 오류",
        description: "API 키와 시크릿 키를 모두 입력해주세요.",
        variant: "destructive",
      });
      return;
    }
    
    saveCredentialsMutation.mutate({
      exchange,
      apiKey: creds.apiKey.trim(),
      secretKey: creds.secretKey.trim()
    });
  };

  const handleTestConnection = (exchange: string) => {
    testConnectionMutation.mutate(exchange);
  };

  const getStatusBadge = (status?: string, lastTested?: string) => {
    if (!status || status === 'not_tested') {
      return <Badge variant="outline">미테스트</Badge>;
    }
    
    if (status === 'connected') {
      return (
        <div className="flex items-center space-x-2">
          <Badge variant="default" className="bg-green-600">
            <CheckCircle className="h-3 w-3 mr-1" />
            연결됨
          </Badge>
          {lastTested && (
            <span className="text-xs text-muted-foreground">
              {new Date(lastTested).toLocaleString('ko-KR')}
            </span>
          )}
        </div>
      );
    }
    
    return <Badge variant="destructive">연결 오류</Badge>;
  };

  if (credsLoading || settingsLoading) {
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
          <SettingsIcon className="h-8 w-8" />
          <span>설정</span>
        </h1>
        <p className="text-muted-foreground">
          거래소 API 키와 자동매매 설정을 관리합니다
        </p>
      </div>

      {/* Security Warning */}
      <Alert>
        <Shield className="h-4 w-4" />
        <AlertDescription>
          API 키는 AES-256 암호화로 안전하게 저장됩니다. 
          읽기 권한만 있는 API 키를 사용하는 것을 권장하며, 
          절대로 출금 권한이 있는 키는 사용하지 마세요.
        </AlertDescription>
      </Alert>

      {/* Exchange API Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Upbit Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Key className="h-5 w-5" />
                <span>업비트 API</span>
              </div>
              {getStatusBadge(upbitCreds.status, upbitCreds.lastTestedAt)}
            </CardTitle>
            <CardDescription>
              업비트 거래소 API 키를 설정합니다
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="upbit-api-key">API Key</Label>
              <Input
                id="upbit-api-key"
                type="password"
                value={upbitCreds.apiKey}
                onChange={(e) =>
                  setUpbitCreds({ ...upbitCreds, apiKey: e.target.value })
                }
                placeholder="업비트 API 키를 입력하세요"
                data-testid="input-upbit-api-key"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="upbit-secret-key">Secret Key</Label>
              <Input
                id="upbit-secret-key"
                type="password"
                value={upbitCreds.secretKey}
                onChange={(e) =>
                  setUpbitCreds({ ...upbitCreds, secretKey: e.target.value })
                }
                placeholder="업비트 시크릿 키를 입력하세요"
                data-testid="input-upbit-secret-key"
              />
            </div>
            
            <div className="flex space-x-2">
              <Button
                onClick={() => handleSaveCredentials('upbit')}
                disabled={saveCredentialsMutation.isPending}
                data-testid="button-save-upbit"
              >
                {saveCredentialsMutation.isPending ? (
                  <LoadingSpinner size="small" className="mr-2" />
                ) : (
                  <Key className="h-4 w-4 mr-2" />
                )}
                저장
              </Button>
              
              <Button
                variant="outline"
                onClick={() => handleTestConnection('upbit')}
                disabled={testConnectionMutation.isPending || !upbitCreds.id}
                data-testid="button-test-upbit"
              >
                {testConnectionMutation.isPending ? (
                  <LoadingSpinner size="small" className="mr-2" />
                ) : null}
                연결 테스트
              </Button>
            </div>
            
            <div className="text-xs text-muted-foreground">
              <p>• 자산 조회 권한만 있는 API 키를 사용하세요</p>
              <p>• 출금, 거래 권한은 비활성화해 주세요</p>
            </div>
          </CardContent>
        </Card>

        {/* Binance Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Key className="h-5 w-5" />
                <span>바이낸스 API</span>
              </div>
              {getStatusBadge(binanceCreds.status, binanceCreds.lastTestedAt)}
            </CardTitle>
            <CardDescription>
              바이낸스 거래소 API 키를 설정합니다
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="binance-api-key">API Key</Label>
              <Input
                id="binance-api-key"
                type="password"
                value={binanceCreds.apiKey}
                onChange={(e) =>
                  setBinanceCreds({ ...binanceCreds, apiKey: e.target.value })
                }
                placeholder="바이낸스 API 키를 입력하세요"
                data-testid="input-binance-api-key"
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="binance-secret-key">Secret Key</Label>
              <Input
                id="binance-secret-key"
                type="password"
                value={binanceCreds.secretKey}
                onChange={(e) =>
                  setBinanceCreds({ ...binanceCreds, secretKey: e.target.value })
                }
                placeholder="바이낸스 시크릿 키를 입력하세요"
                data-testid="input-binance-secret-key"
              />
            </div>
            
            <div className="flex space-x-2">
              <Button
                onClick={() => handleSaveCredentials('binance')}
                disabled={saveCredentialsMutation.isPending}
                data-testid="button-save-binance"
              >
                {saveCredentialsMutation.isPending ? (
                  <LoadingSpinner size="small" className="mr-2" />
                ) : (
                  <Key className="h-4 w-4 mr-2" />
                )}
                저장
              </Button>
              
              <Button
                variant="outline"
                onClick={() => handleTestConnection('binance')}
                disabled={testConnectionMutation.isPending || !binanceCreds.id}
                data-testid="button-test-binance"
              >
                {testConnectionMutation.isPending ? (
                  <LoadingSpinner size="small" className="mr-2" />
                ) : null}
                연결 테스트
              </Button>
            </div>
            
            <div className="text-xs text-muted-foreground">
              <p>• 선물거래 권한이 있는 API 키를 사용하세요</p>
              <p>• IP 제한을 설정하여 보안을 강화하세요</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Important Notes */}
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          <div className="space-y-2">
            <p className="font-medium">중요 안내사항:</p>
            <ul className="list-disc list-inside space-y-1 text-sm">
              <li>API 키는 각 거래소에서 발급받아 입력해주세요</li>
              <li>업비트는 자산 조회 권한만, 바이낸스는 선물거래 권한을 설정하세요</li>
              <li>보안을 위해 정기적으로 API 키를 갱신하시기 바랍니다</li>
              <li>의심스러운 활동이 감지되면 즉시 API 키를 비활성화하세요</li>
            </ul>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
}