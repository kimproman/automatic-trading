import CryptoJS from 'crypto-js';

// Encryption utilities for sensitive data (API keys, etc.)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'kimchi-32char-encryption-key-here';

if (ENCRYPTION_KEY.length !== 32) {
  console.warn('[SECURITY] Warning: ENCRYPTION_KEY should be exactly 32 characters for optimal security');
}

export class EncryptionService {
  private static instance: EncryptionService;
  private readonly secretKey: string;

  private constructor() {
    this.secretKey = ENCRYPTION_KEY.padEnd(32, '0').substring(0, 32);
  }

  public static getInstance(): EncryptionService {
    if (!EncryptionService.instance) {
      EncryptionService.instance = new EncryptionService();
    }
    return EncryptionService.instance;
  }

  /**
   * Encrypt sensitive data (API keys, passwords)
   */
  encrypt(plaintext: string): string {
    try {
      const encrypted = CryptoJS.AES.encrypt(plaintext, this.secretKey).toString();
      return encrypted;
    } catch (error) {
      console.error('[ENCRYPTION] Error encrypting data:', error);
      throw new Error('Encryption failed');
    }
  }

  /**
   * Decrypt sensitive data
   */
  decrypt(ciphertext: string): string {
    try {
      const bytes = CryptoJS.AES.decrypt(ciphertext, this.secretKey);
      const decrypted = bytes.toString(CryptoJS.enc.Utf8);
      
      if (!decrypted) {
        throw new Error('Decryption result is empty');
      }
      
      return decrypted;
    } catch (error) {
      console.error('[ENCRYPTION] Error decrypting data:', error);
      throw new Error('Decryption failed');
    }
  }

  /**
   * Hash passwords with salt
   */
  hashPassword(password: string): string {
    const salt = CryptoJS.lib.WordArray.random(16).toString();
    const hash = CryptoJS.PBKDF2(password, salt, { 
      keySize: 256/32, 
      iterations: 10000 
    }).toString();
    
    return `${salt}:${hash}`;
  }

  /**
   * Verify password against hash
   */
  verifyPassword(password: string, hashedPassword: string): boolean {
    try {
      const [salt, hash] = hashedPassword.split(':');
      const computedHash = CryptoJS.PBKDF2(password, salt, { 
        keySize: 256/32, 
        iterations: 10000 
      }).toString();
      
      return hash === computedHash;
    } catch (error) {
      console.error('[ENCRYPTION] Error verifying password:', error);
      return false;
    }
  }

  /**
   * Generate secure random token
   */
  generateToken(length: number = 32): string {
    return CryptoJS.lib.WordArray.random(length).toString();
  }

  /**
   * Create HMAC signature for API authentication
   */
  createHMAC(message: string, secret: string): string {
    return CryptoJS.HmacSHA256(message, secret).toString();
  }
}

export const encryptionService = EncryptionService.getInstance();