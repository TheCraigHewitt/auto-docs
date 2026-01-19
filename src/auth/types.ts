/**
 * Auth provider types and interfaces
 */

import type { Page } from "playwright";

/**
 * Authentication provider interface
 * Implement this interface to add custom authentication methods
 */
export interface AuthProvider {
  /** Display name for logging */
  name: string;

  /**
   * Authenticate the Playwright page
   * This method should perform all necessary steps to log in the user
   */
  authenticate(page: Page): Promise<void>;

  /**
   * Optional: Verify the user/credentials exist before attempting auth
   * Useful for checking if a test user is set up correctly
   */
  verifyUserExists?(): Promise<boolean>;
}

/**
 * Factory function type for creating auth providers
 */
export type AuthProviderFactory = () => AuthProvider;
