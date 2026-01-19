/**
 * Authentication providers for auto-docs
 */

import type { Page } from "playwright";
import type { AuthProvider } from "./types.js";
import type { AuthConfig, AuthMethod } from "../types.js";
import {
  EmailPasswordAuth,
  createEmailPasswordAuthFromEnv,
} from "./email-password.js";
import { ApiKeyAuth, createApiKeyAuthFromEnv } from "./api-key.js";
import { CookieAuth, createCookieAuthFromEnv } from "./cookie.js";

// Re-export types and classes
export type { AuthProvider } from "./types.js";
export { EmailPasswordAuth } from "./email-password.js";
export type { EmailPasswordAuthOptions } from "./email-password.js";
export { ApiKeyAuth } from "./api-key.js";
export type { ApiKeyAuthOptions } from "./api-key.js";
export { CookieAuth } from "./cookie.js";
export type { CookieAuthOptions } from "./cookie.js";

/**
 * No-op authentication provider
 * Used when no authentication is needed (public pages)
 */
export class NoAuth implements AuthProvider {
  name = "none";

  async authenticate(page: Page): Promise<void> {
    console.log("No authentication configured");
    // No-op - just navigate to establish cookies
  }
}

/**
 * Custom authentication provider wrapper
 * Wraps a user-provided authenticate function
 */
export class CustomAuth implements AuthProvider {
  name = "custom";
  private authenticateFn: (page: Page) => Promise<void>;
  private verifyFn?: () => Promise<boolean>;

  constructor(
    authenticate: (page: Page) => Promise<void>,
    verifyUserExists?: () => Promise<boolean>,
  ) {
    this.authenticateFn = authenticate;
    this.verifyFn = verifyUserExists;
  }

  async authenticate(page: Page): Promise<void> {
    console.log("Running custom authentication...");
    await this.authenticateFn(page);
    console.log("Custom authentication completed");
  }

  async verifyUserExists(): Promise<boolean> {
    if (this.verifyFn) {
      return this.verifyFn();
    }
    return true;
  }
}

/**
 * Create an auth provider based on configuration and environment variables
 */
export function createAuthProvider(
  method: AuthMethod,
  baseUrl: string,
  config?: AuthConfig,
): AuthProvider {
  switch (method) {
    case "email-password":
      return createEmailPasswordAuthFromEnv(baseUrl);

    case "api-key":
      return createApiKeyAuthFromEnv(baseUrl);

    case "cookie":
      return createCookieAuthFromEnv(baseUrl);

    case "custom":
      throw new Error(
        "Custom auth provider must be created manually with CustomAuth class",
      );

    case "none":
    default:
      return new NoAuth();
  }
}

/**
 * Determine auth method from environment variables
 */
export function getAuthMethodFromEnv(): AuthMethod {
  const method = process.env.AUTH_METHOD?.toLowerCase();

  switch (method) {
    case "email-password":
    case "email_password":
    case "emailpassword":
      return "email-password";

    case "api-key":
    case "api_key":
    case "apikey":
      return "api-key";

    case "cookie":
    case "cookies":
      return "cookie";

    case "custom":
      return "custom";

    case "none":
    case "":
    case undefined:
      // Try to auto-detect based on available env vars
      if (
        process.env.AUTH_EMAIL ||
        process.env.DOC_SCREENSHOT_USER_EMAIL ||
        process.env.E2E_TEST_USER_EMAIL
      ) {
        return "email-password";
      }
      if (process.env.AUTH_API_KEY) {
        return "api-key";
      }
      if (process.env.AUTH_COOKIES) {
        return "cookie";
      }
      return "none";

    default:
      console.warn(`Unknown auth method "${method}", defaulting to "none"`);
      return "none";
  }
}
