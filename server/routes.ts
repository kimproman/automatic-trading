import type { Express } from 'express';
import { createServer, type Server } from 'http';
import WebSocket from 'ws';
import { storage } from './storage.js';
import { requireAuth, optionalAuth, authService, rateLimit } from './utils/auth.js';
import { kimchiService } from './services/kimchi-service.js';
import { autoTradingService } from './services/trading-service.js';
import { z } from 'zod';

// WebSocket server for real-time updates
let wss: WebSocket.Server;
let kimchiUpdateInterval: NodeJS.Timeout;

export async function registerRoutes(app: Express): Promise<Server> {
  // CORS and security middleware
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = [
      process.env.CLIENT_ORIGIN || 'http://localhost:5173',
      process.env.PRODUCTION_DOMAIN || 'http://49.50.135.114:5000'
    ];

    if (allowedOrigins.includes(origin)) {
      res.header('Access-Control-Allow-Origin', origin);
    }
    
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Access-Control-Allow-Credentials', 'true');

    if (req.method === 'OPTIONS') {
      res.sendStatus(200);
    } else {
      next();
    }
  });

  // Health check endpoint
  app.get('/api/health', (req, res) => {
    res.json({ 
      status: 'healthy', 
      timestamp: new Date().toISOString(),
      version: '4.0.0-optimized',
      environment: process.env.NODE_ENV || 'development'
    });
  });

  // Authentication routes
  const loginSchema = z.object({
    username: z.string().min(3).max(50),
    password: z.string().min(6).max(100)
  });

  const registerSchema = z.object({
    username: z.string().min(3).max(50),
    email: z.string().email().optional(),
    password: z.string().min(6).max(100),
    firstName: z.string().max(50).optional(),
    lastName: z.string().max(50).optional()
  });

  app.post('/api/auth/login', rateLimit(10, 60000), async (req, res) => {
    try {
      const { username, password } = loginSchema.parse(req.body);

      const user = await storage.getUserByUsername(username);
      if (!user) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      const isValidPassword = await authService.verifyPassword(password, user.passwordHash);
      if (!isValidPassword) {
        return res.status(401).json({ success: false, message: 'Invalid credentials' });
      }

      if (!user.isActive) {
        return res.status(401).json({ success: false, message: 'Account is deactivated' });
      }

      // Update last login
      await storage.updateUser(user.id, { lastLoginAt: new Date() });

      const token = authService.generateToken(user);
      
      res.cookie('authToken', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        sameSite: 'strict'
      });

      res.json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role
        },
        token
      });
    } catch (error) {
      console.error('[AUTH] Login error:', error);
      res.status(400).json({ success: false, message: 'Invalid request data' });
    }
  });

  app.post('/api/auth/register', rateLimit(5, 300000), async (req, res) => {
    try {
      const userData = registerSchema.parse(req.body);

      // Check if username already exists
      const existingUser = await storage.getUserByUsername(userData.username);
      if (existingUser) {
        return res.status(400).json({ success: false, message: 'Username already exists' });
      }

      const user = await storage.createUser(userData);
      const token = authService.generateToken(user);

      res.cookie('authToken', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: 'strict'
      });

      res.json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role
        },
        token
      });
    } catch (error) {
      console.error('[AUTH] Register error:', error);
      res.status(400).json({ success: false, message: 'Registration failed' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    res.clearCookie('authToken');
    res.json({ success: true, message: 'Logged out successfully' });
  });

  app.get('/api/auth/me', requireAuth, async (req, res) => {
    try {
      const user = await storage.getUser(req.userId!);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }

      res.json({
        success: true,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role
        }
      });
    } catch (error) {
      console.error('[AUTH] Get user error:', error);
      res.status(500).json({ success: false, message: 'Internal server error' });
    }
  });

  // Kimchi premium routes
  app.get('/api/kimchi/current', optionalAuth, async (req, res) => {
    try {
      const kimchiData = await kimchiService.calculateAllKimchiPremiums();
      res.json({ success: true, data: kimchiData });
    } catch (error) {
      console.error('[KIMCHI] Current data error:', error);
      res.status(500).json({ success: false, message: 'Failed to get current kimchi data' });
    }
  });

  app.get('/api/kimchi/history/:symbol', optionalAuth, async (req, res) => {
    try {
      const { symbol } = req.params;
      const hours = parseInt(req.query.hours as string) || 24;
      
      const history = await kimchiService.getHistoricalKimchiData(symbol, hours);
      res.json({ success: true, data: history });
    } catch (error) {
      console.error('[KIMCHI] History error:', error);
      res.status(500).json({ success: false, message: 'Failed to get kimchi history' });
    }
  });

  // Trading settings routes
  app.get('/api/trading/settings', requireAuth, async (req, res) => {
    try {
      const settings = await storage.getUserTradingSettings(req.userId!);
      res.json({ success: true, data: settings });
    } catch (error) {
      console.error('[TRADING] Get settings error:', error);
      res.status(500).json({ success: false, message: 'Failed to get trading settings' });
    }
  });

  app.put('/api/trading/settings', requireAuth, async (req, res) => {
    try {
      const settings = await storage.createOrUpdateTradingSettings(req.userId!, req.body);
      res.json({ success: true, data: settings });
    } catch (error) {
      console.error('[TRADING] Update settings error:', error);
      res.status(500).json({ success: false, message: 'Failed to update trading settings' });
    }
  });

  // Trading strategies routes
  app.get('/api/trading/strategies', requireAuth, async (req, res) => {
    try {
      const strategies = await storage.getUserStrategies(req.userId!);
      res.json({ success: true, data: strategies });
    } catch (error) {
      console.error('[TRADING] Get strategies error:', error);
      res.status(500).json({ success: false, message: 'Failed to get strategies' });
    }
  });

  app.post('/api/trading/strategies', requireAuth, async (req, res) => {
    try {
      const strategy = await storage.createStrategy(req.userId!, req.body);
      res.json({ success: true, data: strategy });
    } catch (error) {
      console.error('[TRADING] Create strategy error:', error);
      res.status(500).json({ success: false, message: 'Failed to create strategy' });
    }
  });

  app.put('/api/trading/strategies/:id', requireAuth, async (req, res) => {
    try {
      const strategyId = parseInt(req.params.id);
      const strategy = await storage.updateStrategy(strategyId, req.userId!, req.body);
      
      if (!strategy) {
        return res.status(404).json({ success: false, message: 'Strategy not found' });
      }

      res.json({ success: true, data: strategy });
    } catch (error) {
      console.error('[TRADING] Update strategy error:', error);
      res.status(500).json({ success: false, message: 'Failed to update strategy' });
    }
  });

  app.delete('/api/trading/strategies/:id', requireAuth, async (req, res) => {
    try {
      const strategyId = parseInt(req.params.id);
      const deleted = await storage.deleteStrategy(strategyId, req.userId!);
      
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Strategy not found' });
      }

      res.json({ success: true, message: 'Strategy deleted successfully' });
    } catch (error) {
      console.error('[TRADING] Delete strategy error:', error);
      res.status(500).json({ success: false, message: 'Failed to delete strategy' });
    }
  });

  // Auto trading control routes
  app.post('/api/trading/start', requireAuth, rateLimit(5, 60000), async (req, res) => {
    try {
      const started = await autoTradingService.startAutoTrading(req.userId!);
      res.json({ success: started, message: started ? 'Auto trading started' : 'Failed to start auto trading' });
    } catch (error) {
      console.error('[TRADING] Start error:', error);
      res.status(500).json({ success: false, message: 'Failed to start auto trading' });
    }
  });

  app.post('/api/trading/stop', requireAuth, async (req, res) => {
    try {
      const stopped = await autoTradingService.stopAutoTrading(req.userId!);
      res.json({ success: stopped, message: stopped ? 'Auto trading stopped' : 'Auto trading was not running' });
    } catch (error) {
      console.error('[TRADING] Stop error:', error);
      res.status(500).json({ success: false, message: 'Failed to stop auto trading' });
    }
  });

  app.get('/api/trading/status', requireAuth, async (req, res) => {
    try {
      const isActive = autoTradingService.isUserTradingActive(req.userId!);
      res.json({ success: true, isActive });
    } catch (error) {
      console.error('[TRADING] Status error:', error);
      res.status(500).json({ success: false, message: 'Failed to get trading status' });
    }
  });

  // Positions routes
  app.get('/api/trading/positions', requireAuth, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const positions = await autoTradingService.getUserPositions(req.userId!, limit);
      res.json({ success: true, data: positions });
    } catch (error) {
      console.error('[TRADING] Get positions error:', error);
      res.status(500).json({ success: false, message: 'Failed to get positions' });
    }
  });

  app.get('/api/trading/positions/open', requireAuth, async (req, res) => {
    try {
      const positions = await autoTradingService.getUserOpenPositions(req.userId!);
      res.json({ success: true, data: positions });
    } catch (error) {
      console.error('[TRADING] Get open positions error:', error);
      res.status(500).json({ success: false, message: 'Failed to get open positions' });
    }
  });

  // System alerts routes
  app.get('/api/alerts', requireAuth, async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const alerts = await storage.getUserAlerts(req.userId!, limit);
      res.json({ success: true, data: alerts });
    } catch (error) {
      console.error('[ALERTS] Get alerts error:', error);
      res.status(500).json({ success: false, message: 'Failed to get alerts' });
    }
  });

  app.put('/api/alerts/:id/read', requireAuth, async (req, res) => {
    try {
      const alertId = parseInt(req.params.id);
      const marked = await storage.markAlertAsRead(alertId, req.userId!);
      res.json({ success: marked, message: marked ? 'Alert marked as read' : 'Failed to mark alert as read' });
    } catch (error) {
      console.error('[ALERTS] Mark read error:', error);
      res.status(500).json({ success: false, message: 'Failed to mark alert as read' });
    }
  });

  // Exchange credentials routes
  app.post('/api/exchanges/credentials', requireAuth, async (req, res) => {
    try {
      const { exchange, apiKey, apiSecret } = req.body;
      
      if (!exchange || !apiKey || !apiSecret) {
        return res.status(400).json({ success: false, message: 'Missing required fields' });
      }

      await storage.saveExchangeCredentials(req.userId!, exchange, apiKey, apiSecret);
      res.json({ success: true, message: 'Credentials saved successfully' });
    } catch (error) {
      console.error('[EXCHANGES] Save credentials error:', error);
      res.status(500).json({ success: false, message: 'Failed to save credentials' });
    }
  });

  // Create HTTP server
  const httpServer = createServer(app);

  // Setup WebSocket server for real-time updates
  wss = new WebSocket.Server({ 
    server: httpServer,
    path: '/ws'
  });

  wss.on('connection', (ws, req) => {
    console.log('[WS] New client connected');
    
    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        console.log('[WS] Received message:', data.type);
        
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
        }
      } catch (error) {
        console.error('[WS] Message parse error:', error);
      }
    });

    ws.on('close', () => {
      console.log('[WS] Client disconnected');
    });

    ws.on('error', (error) => {
      console.error('[WS] Client error:', error);
    });

    // Send initial kimchi data
    sendKimchiData();
  });

  // Broadcast kimchi data to all connected clients
  async function sendKimchiData() {
    try {
      const kimchiData = await kimchiService.calculateAllKimchiPremiums();
      
      if (kimchiData.length > 0) {
        // Save to database
        await kimchiService.saveKimchiData(kimchiData);

        // Broadcast to WebSocket clients
        const message = JSON.stringify({
          type: 'kimchi_update',
          data: kimchiData,
          timestamp: new Date().toISOString()
        });

        wss.clients.forEach(client => {
          if (client.readyState === WebSocket.OPEN) {
            client.send(message);
          }
        });
      }
    } catch (error) {
      console.error('[WS] Error sending kimchi data:', error);
    }
  }

  // Start periodic kimchi data updates
  kimchiUpdateInterval = setInterval(sendKimchiData, 5000);

  // Cleanup on server shutdown
  process.on('SIGINT', () => {
    console.log('[SERVER] Shutting down gracefully...');
    
    if (kimchiUpdateInterval) {
      clearInterval(kimchiUpdateInterval);
    }
    
    autoTradingService.cleanup();
    
    wss.clients.forEach(client => {
      client.close();
    });
    
    httpServer.close(() => {
      console.log('[SERVER] HTTP server closed');
      process.exit(0);
    });
  });

  return httpServer;
}

export { wss };