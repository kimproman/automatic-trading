# 김치프리미엄 v4.0 배포 가이드

## 📦 완성된 패키지 다운로드

1. **압축파일**: `kimchi-premium-v4-optimized.tar.gz` (23KB)
2. **GitHub 업로드 권장**: 완전한 소스코드 백업 및 버전 관리

## 🚀 한국 서버 배포 (권장)

### 서버 요구사항
- **OS**: Ubuntu 20.04+ 또는 CentOS 8+
- **메모리**: 최소 2GB RAM (4GB 권장)
- **저장공간**: 최소 10GB (로그 및 데이터베이스용)
- **네트워크**: 안정적인 인터넷 연결

### 1. 서버 초기 설정

```bash
# 시스템 업데이트
sudo apt update && sudo apt upgrade -y

# Node.js 20 설치
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# PostgreSQL 설치
sudo apt update
sudo apt install postgresql postgresql-contrib -y

# PM2 설치 (프로세스 관리)
sudo npm install -g pm2
```

### 2. 데이터베이스 설정

```bash
# PostgreSQL 시작
sudo systemctl start postgresql
sudo systemctl enable postgresql

# 데이터베이스 생성
sudo -u postgres createdb kimchi_premium
sudo -u postgres createuser --interactive
# 사용자명: kimchi_user
# 슈퍼유저 권한: y

# 비밀번호 설정
sudo -u postgres psql
ALTER USER kimchi_user PASSWORD 'your_secure_password';
GRANT ALL PRIVILEGES ON DATABASE kimchi_premium TO kimchi_user;
\q
```

### 3. 프로젝트 배포

```bash
# 프로젝트 디렉토리 생성
mkdir -p /opt/kimchi-premium
cd /opt/kimchi-premium

# 압축파일 업로드 후 압축 해제
tar -xzf kimchi-premium-v4-optimized.tar.gz

# 의존성 설치
npm install

# 환경변수 설정
cp .env.example .env
nano .env
```

### 4. 환경변수 설정 (.env)

```env
# 데이터베이스
DATABASE_URL=postgresql://kimchi_user:your_secure_password@localhost:5432/kimchi_premium

# 보안 키 (32자리 랜덤 문자열 생성)
JWT_SECRET=your-jwt-secret-key-32-chars-long
ENCRYPTION_KEY=your-encryption-key-32-chars-long
SESSION_SECRET=your-session-secret-key-32-chars

# 서버 설정
NODE_ENV=production
PORT=5000
CLIENT_ORIGIN=http://49.50.135.114:5000

# API 키 (선택사항)
CRYPTOCOMPARE_API_KEY=your-cryptocompare-api-key
```

### 5. 데이터베이스 마이그레이션

```bash
# 테이블 생성
npm run db:push

# 관리자 계정 생성 (선택사항)
npm run create-admin
```

### 6. 프로덕션 빌드 및 실행

```bash
# 프로덕션 빌드
npm run build

# PM2로 서버 시작
pm2 start ecosystem.config.js
pm2 save
pm2 startup

# 상태 확인
pm2 status
pm2 logs
```

### 7. 방화벽 및 보안 설정

```bash
# UFW 방화벽 설정
sudo ufw allow 22      # SSH
sudo ufw allow 5000    # 애플리케이션
sudo ufw enable

# Nginx 리버스 프록시 (선택사항)
sudo apt install nginx -y
```

## 🔧 Nginx 설정 (선택사항)

```nginx
server {
    listen 80;
    server_name 49.50.135.114;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket 지원
    location /ws {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
    }
}
```

## 📊 모니터링 및 유지보수

### 로그 확인
```bash
# 애플리케이션 로그
pm2 logs

# 시스템 로그
sudo journalctl -f -u kimchi-premium
```

### 성능 모니터링
```bash
# CPU, 메모리 사용률
pm2 monit

# 시스템 리소스
htop
```

### 백업 설정
```bash
# 데이터베이스 백업 스크립트
#!/bin/bash
pg_dump -U kimchi_user kimchi_premium > /backup/kimchi_$(date +%Y%m%d_%H%M%S).sql

# Crontab에 추가 (매일 새벽 2시)
crontab -e
0 2 * * * /backup/backup_db.sh
```

## 🎯 바이낸스 API 제한 해결

한국 서버에서는 바이낸스 API 지역 제한이 자동으로 해결됩니다:
- ✅ **업비트 API**: IP 제한 없음
- ✅ **바이낸스 선물 API**: 한국 서버에서 정상 작동
- ✅ **실시간 가격**: 직접 API 호출 가능
- ✅ **지연 시간 최소화**: 한국-한국 서버 간 통신

## 🔐 보안 체크리스트

- [ ] 강력한 JWT_SECRET, ENCRYPTION_KEY 설정
- [ ] PostgreSQL 사용자 비밀번호 설정
- [ ] 방화벽 설정으로 필요한 포트만 열기
- [ ] 정기적인 시스템 업데이트
- [ ] SSL/TLS 인증서 설정 (Let's Encrypt 권장)
- [ ] 정기적인 데이터베이스 백업

## 🚨 트러블슈팅

### 서버 시작 실패
```bash
# 포트 충돌 확인
sudo netstat -tlnp | grep :5000

# 권한 문제 해결
sudo chown -R $USER:$USER /opt/kimchi-premium
```

### 데이터베이스 연결 실패
```bash
# PostgreSQL 상태 확인
sudo systemctl status postgresql

# 연결 테스트
psql -U kimchi_user -h localhost -d kimchi_premium
```

### 메모리 부족
```bash
# 스왑 파일 생성
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

## 📱 최종 확인

배포 완료 후 다음 URL에서 시스템 정상 작동 확인:

1. **메인 대시보드**: `http://49.50.135.114:5000`
2. **API 헬스체크**: `http://49.50.135.114:5000/api/health`
3. **WebSocket 연결**: `ws://49.50.135.114:5000/ws`

모든 설정이 완료되면 24시간 무인 김치프리미엄 자동매매 시스템이 작동합니다!

---

**📞 지원**: 배포 중 문제 발생 시 GitHub Issues 또는 문서를 참조하세요.