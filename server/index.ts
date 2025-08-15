import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { registerRoutes } from './routes.js';
import { exchangeRateService } from './services/exchange-service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '5000');

// Middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static files in production
if (process.env.NODE_ENV === 'production') {
  const clientDistPath = join(__dirname, '../client/dist');
  app.use(express.static(clientDistPath));
  
  // Catch-all handler for client-side routing
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next(); // Let API routes handle their own 404s
    }
    res.sendFile(join(clientDistPath, 'index.html'));
  });
}

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('[SERVER] Error:', err.message);
  console.error('[SERVER] Stack:', err.stack);
  
  if (res.headersSent) {
    return next(err);
  }

  res.status(500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message
  });
});

// Start server
async function startServer() {
  try {
    console.log('🚀 Starting Kimchi Premium v4.0 Optimized Server...');
    
    // Initialize services
    console.log('📊 Initializing exchange rate service...');
    await exchangeRateService.getCurrentRate();
    
    // Setup routes and WebSocket
    const httpServer = await registerRoutes(app);
    
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`✅ 서버가 포트 ${PORT}에서 시작되었습니다`);
      console.log(`🌍 환경: ${process.env.NODE_ENV || 'development'}`);
      
      if (process.env.NODE_ENV === 'development') {
        console.log(`🔗 CORS 허용 오리진: ${process.env.CLIENT_ORIGIN || 'http://localhost:5173'}`);
        console.log(`📱 개발 서버: http://localhost:${PORT}`);
        console.log(`🔌 WebSocket: ws://localhost:${PORT}/ws`);
      } else {
        console.log(`🌐 프로덕션 서버: http://0.0.0.0:${PORT}`);
        console.log(`🔌 WebSocket: ws://0.0.0.0:${PORT}/ws`);
      }
      
      console.log('💰 김치프리미엄 자동매매 시스템 준비 완료!');
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      console.log('🛑 SIGTERM received, shutting down gracefully...');
      httpServer.close(() => {
        console.log('✅ HTTP server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('❌ Server startup failed:', error);
    process.exit(1);
  }
}

startServer();