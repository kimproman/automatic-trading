import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import type { Request, Response, NextFunction } from 'express';
import type { User } from '../../shared/schema.js';

const JWT_SECRET = process.env.JWT_SECRET || 'kimchi-jwt-secret-key';
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12');

// Extend Express Request to include user
declare global {
  namespace Express {
    interface Request {
      user?: User;
      userId?: number;
    }
  }
}

export class AuthService {
  private static instance: AuthService;

  private constructor() {}

  public static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  /**
   * Hash password with bcrypt
   */
  async hashPassword(password: string): Promise<string> {
    try {
      return await bcrypt.hash(password, BCRYPT_ROUNDS);
    } catch (error) {
      console.error('[AUTH] Password hashing failed:', error);
      throw new Error('Password hashing failed');
    }
  }

  /**
   * Verify password against hash
   */
  async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    try {
      return await bcrypt.compare(password, hashedPassword);
    } catch (error) {
      console.error('[AUTH] Password verification failed:', error);
      return false;
    }
  }

  /**
   * Generate JWT token
   */
  generateToken(user: User): string {
    try {
      const payload = {
        userId: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60) // 24 hours
      };

      return jwt.sign(payload, JWT_SECRET);
    } catch (error) {
      console.error('[AUTH] Token generation failed:', error);
      throw new Error('Token generation failed');
    }
  }

  /**
   * Verify and decode JWT token
   */
  verifyToken(token: string): any {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (error) {
      console.error('[AUTH] Token verification failed:', error);
      throw new Error('Invalid token');
    }
  }

  /**
   * Extract token from request headers
   */
  extractTokenFromRequest(req: Request): string | null {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }

    // Also check for token in cookies
    const cookieToken = req.cookies?.authToken;
    if (cookieToken) {
      return cookieToken;
    }

    return null;
  }

  /**
   * Validate user permissions
   */
  hasPermission(userRole: string, requiredRole: string): boolean {
    const roleHierarchy = ['user', 'premium', 'admin'];
    const userRoleIndex = roleHierarchy.indexOf(userRole || 'user');
    const requiredRoleIndex = roleHierarchy.indexOf(requiredRole);
    
    return userRoleIndex >= requiredRoleIndex;
  }
}

export const authService = AuthService.getInstance();

/**
 * Authentication middleware
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = authService.extractTokenFromRequest(req);
    
    if (!token) {
      return res.status(401).json({ 
        success: false, 
        message: 'Authentication token required' 
      });
    }

    const decoded = authService.verifyToken(token);
    req.userId = decoded.userId;
    
    next();
  } catch (error) {
    console.error('[AUTH] Authentication failed:', error);
    res.status(401).json({ 
      success: false, 
      message: 'Invalid authentication token' 
    });
  }
}

/**
 * Role-based authorization middleware
 */
export function requireRole(role: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ 
        success: false, 
        message: 'User not authenticated' 
      });
    }

    if (!authService.hasPermission(req.user.role || 'user', role)) {
      return res.status(403).json({ 
        success: false, 
        message: 'Insufficient permissions' 
      });
    }

    next();
  };
}

/**
 * Optional authentication middleware (for routes that work with/without auth)
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = authService.extractTokenFromRequest(req);
    
    if (token) {
      const decoded = authService.verifyToken(token);
      req.userId = decoded.userId;
    }
    
    next();
  } catch (error) {
    // Ignore authentication errors for optional auth
    next();
  }
}

/**
 * Rate limiting per user
 */
const rateLimitMap = new Map<number, { count: number; resetTime: number }>();

export function rateLimit(maxRequests: number = 100, windowMs: number = 60000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const userId = req.userId;
    
    if (!userId) {
      return next(); // Skip rate limiting for unauthenticated requests
    }

    const now = Date.now();
    const userRateLimit = rateLimitMap.get(userId);

    if (!userRateLimit || now > userRateLimit.resetTime) {
      rateLimitMap.set(userId, { count: 1, resetTime: now + windowMs });
      return next();
    }

    if (userRateLimit.count >= maxRequests) {
      return res.status(429).json({ 
        success: false, 
        message: 'Rate limit exceeded. Please try again later.' 
      });
    }

    userRateLimit.count++;
    next();
  };
}