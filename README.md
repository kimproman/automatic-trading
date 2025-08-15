# Kimchi Premium v4.0 Optimized - 완전 재구축

> 업비트와 바이낸스 간 비트코인 김치프리미엄 자동매매 시스템 (완전 재구축 버전)

## 🚀 주요 특징

### 완전 재구축 최적화
- **보안 강화**: JWT 토큰 기반 인증, 암호화된 API 키 저장
- **성능 최적화**: 실시간 WebSocket, 효율적인 API 호출 관리
- **PostgreSQL 완전 지원**: Drizzle ORM으로 안정적인 데이터베이스 관리
- **지역 제한 해결**: CryptoCompare API로 바이낸스 대체
- **실시간 환율**: Google Finance + ExchangeRate-API 다중 백업

### 자동매매 특화 기능
- **정밀한 진입/청산**: 사용자 설정값 정확 매칭 시스템
- **24시간 무인 운영**: 진입→청산→재진입 자동 반복
- **다중 전략 지원**: 양수/음수 김프 동시 거래
- **실시간 모니터링**: WebSocket 기반 실시간 업데이트
- **리스크 관리**: 손실 제한, 포지션 크기 제한

## 📋 기술 스택

### Backend
- **Node.js** + **TypeScript**
- **Express.js** (REST API)
- **PostgreSQL** + **Drizzle ORM**
- **WebSocket** (실시간 통신)
- **JWT** (인증)

### Frontend
- **React 18** + **TypeScript**
- **Vite** (빌드 도구)
- **Tailwind CSS** + **shadcn/ui**
- **TanStack Query** (상태 관리)
- **Wouter** (라우팅)

## ⚡ 빠른 시작

### 1. 환경 설정

```bash
# 의존성 설치
npm install

# 환경변수 설정
cp .env.example .env
# .env 파일을 편집하여 데이터베이스 URL 설정
```

### 2. 데이터베이스 설정

```bash
# 데이터베이스 마이그레이션
npm run db:push

# 관리자 계정 생성 (선택사항)
npm run create-admin
```

### 3. 서버 실행

```bash
# 개발 모드
npm run dev

# 프로덕션 모드
npm run build
npm start
```

서버가 `http://localhost:5000`에서 실행됩니다.

## 🔧 환경변수 설정

```env
# 데이터베이스
DATABASE_URL=postgresql://user:password@localhost:5432/kimchi_premium

# 보안 키
JWT_SECRET=your-jwt-secret-key-32-chars-long
ENCRYPTION_KEY=your-encryption-key-32-chars-long
SESSION_SECRET=your-session-secret-key

# 서버 설정
NODE_ENV=production
PORT=5000
CLIENT_ORIGIN=http://localhost:5173

# API 키 (선택사항)
CRYPTOCOMPARE_API_KEY=your-cryptocompare-api-key

# 업비트/바이낸스 API 키 (사용자별 설정)
# 앱 내에서 설정하거나 환경변수로 기본값 설정 가능
```

## 📊 자동매매 설정

### 1. 거래소 API 키 연결
- 업비트 API 키 (읽기 권한)
- 바이낸스 선물거래소 API 키 (거래 권한)

### 2. 자동매매 전략 설정
```javascript
{
  "symbol": "BTC",
  "entryRate": 1.1,     // 진입 김프율 (%)
  "exitRate": 1.5,      // 청산 김프율 (%)
  "tolerance": 0.1,     // 허용 오차 (%)
  "leverage": 3,        // 레버리지 (1-10배)
  "investmentAmount": 10000000  // 투자금액 (원)
}
```

### 3. 자동매매 시작
- 설정 완료 후 "자동매매 시작" 버튼 클릭
- 24시간 무인 자동매매 실행
- 실시간 포지션 및 수익 모니터링

## 🏗️ 프로젝트 구조

```
kimchi-premium-v4-optimized/
├── server/                 # 백엔드 서버
│   ├── services/          # 핵심 비즈니스 로직
│   │   ├── exchange-service.ts    # 거래소 API 서비스
│   │   ├── kimchi-service.ts      # 김프 계산 서비스
│   │   └── trading-service.ts     # 자동매매 서비스
│   ├── utils/             # 유틸리티
│   │   ├── auth.ts        # 인증 관리
│   │   └── encryption.ts  # 암호화 서비스
│   ├── db.ts             # 데이터베이스 연결
│   ├── storage.ts        # 데이터 접근 계층
│   ├── routes.ts         # API 라우트
│   └── index.ts          # 서버 엔트리포인트
├── client/               # 프론트엔드
│   └── src/
├── shared/              # 공유 타입 정의
│   └── schema.ts        # 데이터베이스 스키마
└── package.json         # 프로젝트 설정
```

## 🔐 보안 기능

- **JWT 토큰 인증**: 안전한 사용자 세션 관리
- **API 키 암호화**: AES 암호화로 거래소 키 보호
- **비밀번호 해싱**: bcrypt 해싱으로 비밀번호 보호
- **CORS 보안**: 허용된 도메인만 접근 가능
- **Rate Limiting**: API 호출 속도 제한

## 📈 김치프리미엄 계산

```javascript
// 김프율 계산 공식
kimchiPremium = (업비트가격 - 바이낸스선물가격×환율) / (바이낸스선물가격×환율) × 100

// 예시: BTC 김프율 +1.2%
// 업비트: 163,900,000원
// 바이낸스: $117,400 × 1,390원 = 163,186,000원
// 김프율: (163,900,000 - 163,186,000) / 163,186,000 × 100 = +0.44%
```

## 🤖 자동매매 로직

### 진입 조건
- 김프율이 설정한 진입율 ± 허용오차 범위에 도달
- 기존 포지션이 없는 상태
- 사용자 설정 투자금액으로 포지션 크기 계산

### 청산 조건
- 김프율이 설정한 청산율 ± 허용오차 범위에 도달
- 수익 실현 후 자동으로 다음 기회 대기

### 헷지 전략
- **업비트**: 현물 매수 (김프 수익)
- **바이낸스**: 선물 숏 (가격 하락 헷지)
- **결과**: 가격 변동과 무관하게 김프 차익 실현

## 🔍 실시간 모니터링

- **김프율 차트**: 실시간 김프율 변화 추적
- **포지션 현황**: 진입가, 현재가, 손익 실시간 업데이트
- **거래 내역**: 모든 진입/청산 기록 보관
- **수익 통계**: 일간/월간 수익률 분석

## 📞 지원 및 문의

- **GitHub Issues**: 버그 리포트 및 기능 요청
- **Documentation**: 상세한 API 문서 및 가이드
- **Community**: 사용자 커뮤니티 및 팁 공유

## ⚠️ 주의사항

1. **투자 위험**: 가상화폐 거래는 원금 손실 위험이 있습니다
2. **API 키 보안**: 거래소 API 키를 안전하게 관리하세요
3. **네트워크 안정성**: 안정적인 인터넷 연결이 필요합니다
4. **법적 준수**: 해당 지역의 가상화폐 관련 법규를 준수하세요

## 📝 라이선스

MIT License - 개인적/상업적 사용 모두 허용

---

**Kimchi Premium v4.0 Optimized** - 완전 재구축된 프로페셔널 김치프리미엄 자동매매 시스템