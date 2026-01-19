/**
 * Email/Password authentication provider
 * Works with Supabase, Firebase, and custom email/password auth systems
 */

import type { Page } from "playwright";
import type { AuthProvider } from "./types.js";

export interface EmailPasswordAuthOptions {
  /** Base URL of the application */
  baseUrl: string;
  /** Email address */
  email: string;
  /** Password */
  password: string;
  /** Login page path (default: "/login") */
  loginPath?: string;
  /** Login API endpoint for direct API auth (default: "/api/auth/login") */
  loginApiEndpoint?: string;
  /** Use API-based login instead of form-based (default: true) */
  useApiLogin?: boolean;
  /** Email input selector for form-based login */
  emailSelector?: string;
  /** Password input selector for form-based login */
  passwordSelector?: string;
  /** Submit button selector for form-based login */
  submitSelector?: string;
  /** Vercel bypass token for protected deployments */
  vercelBypassToken?: string;
  /** URL pattern to verify successful auth */
  successUrlPattern?: RegExp;
  /** Selector to wait for after successful auth */
  successSelector?: string;
  /** Timeout in ms for authentication (default: 30000) */
  timeout?: number;
}

/**
 * Email/Password authentication provider
 * Supports both API-based and form-based login flows
 */
export class EmailPasswordAuth implements AuthProvider {
  name = "email-password";
  private options: Required<
    Pick<EmailPasswordAuthOptions, "baseUrl" | "email" | "password">
  > &
    EmailPasswordAuthOptions;

  constructor(options: EmailPasswordAuthOptions) {
    if (!options.baseUrl) {
      throw new Error("EmailPasswordAuth: baseUrl is required");
    }
    if (!options.email) {
      throw new Error("EmailPasswordAuth: email is required");
    }
    if (!options.password) {
      throw new Error("EmailPasswordAuth: password is required");
    }

    this.options = {
      loginPath: "/login",
      loginApiEndpoint: "/api/auth/login",
      useApiLogin: true,
      emailSelector: 'input[type="email"], input[name="email"]',
      passwordSelector: 'input[type="password"], input[name="password"]',
      submitSelector: 'button[type="submit"]',
      successUrlPattern: /(dashboard|home|channels)/,
      timeout: 30000,
      ...options,
    };
  }

  async authenticate(page: Page): Promise<void> {
    const { baseUrl, vercelBypassToken, timeout } = this.options;

    console.log(`Authenticating at ${baseUrl}...`);

    // Set up Vercel bypass if available
    if (vercelBypassToken) {
      const bypassUrl = `${baseUrl}/?x-vercel-set-bypass-cookie=true&x-vercel-protection-bypass=${vercelBypassToken}`;
      await page.goto(bypassUrl, {
        timeout,
        waitUntil: "domcontentloaded",
      });
    }

    if (this.options.useApiLogin) {
      await this.authenticateViaApi(page);
    } else {
      await this.authenticateViaForm(page);
    }

    // Verify authentication succeeded
    await this.verifyAuthentication(page);

    console.log(`Authenticated as ${this.options.email}`);
  }

  /**
   * Authenticate using direct API call
   */
  private async authenticateViaApi(page: Page): Promise<void> {
    const {
      baseUrl,
      loginPath,
      loginApiEndpoint,
      email,
      password,
      vercelBypassToken,
      timeout,
    } = this.options;

    // Navigate to login page first to establish cookies
    await page.goto(`${baseUrl}${loginPath}`, {
      timeout,
      waitUntil: "domcontentloaded",
    });

    // Build API URL with bypass if needed
    let apiUrl = `${baseUrl}${loginApiEndpoint}`;
    if (vercelBypassToken) {
      apiUrl += `?x-vercel-protection-bypass=${vercelBypassToken}`;
    }

    // Login via API
    const response = await page.request.post(apiUrl, {
      data: { email, password },
    });

    if (!response.ok()) {
      const body = await response.text();
      throw new Error(
        `Failed to authenticate via API: ${response.status()} - ${body}`,
      );
    }
  }

  /**
   * Authenticate using form submission
   */
  private async authenticateViaForm(page: Page): Promise<void> {
    const {
      baseUrl,
      loginPath,
      email,
      password,
      emailSelector,
      passwordSelector,
      submitSelector,
      vercelBypassToken,
      timeout,
    } = this.options;

    // Build login URL with bypass if needed
    let loginUrl = `${baseUrl}${loginPath}`;
    if (vercelBypassToken) {
      loginUrl += `?x-vercel-protection-bypass=${vercelBypassToken}`;
    }

    await page.goto(loginUrl, {
      timeout,
      waitUntil: "domcontentloaded",
    });

    // Fill in credentials
    await page.fill(emailSelector!, email);
    await page.fill(passwordSelector!, password);

    // Submit form
    await page.click(submitSelector!);
  }

  /**
   * Verify authentication was successful
   */
  private async verifyAuthentication(page: Page): Promise<void> {
    const {
      baseUrl,
      successUrlPattern,
      successSelector,
      vercelBypassToken,
      timeout,
    } = this.options;

    // Navigate to a protected page
    let verifyUrl = `${baseUrl}/dashboard`;
    if (vercelBypassToken) {
      verifyUrl += `?x-vercel-protection-bypass=${vercelBypassToken}`;
    }

    await page.goto(verifyUrl);

    // Wait for URL pattern or selector
    if (successUrlPattern) {
      try {
        await page.waitForURL(successUrlPattern, { timeout: timeout! / 2 });
      } catch {
        throw new Error(
          `Authentication failed: URL did not match pattern ${successUrlPattern}`,
        );
      }
    }

    if (successSelector) {
      try {
        await page.waitForSelector(successSelector, { timeout: timeout! / 2 });
      } catch {
        throw new Error(
          `Authentication failed: selector ${successSelector} not found`,
        );
      }
    }
  }
}

/**
 * Create an EmailPasswordAuth provider from environment variables
 */
export function createEmailPasswordAuthFromEnv(
  baseUrl: string,
): EmailPasswordAuth {
  const email =
    process.env.AUTH_EMAIL ||
    process.env.DOC_SCREENSHOT_USER_EMAIL ||
    process.env.E2E_TEST_USER_EMAIL;

  const password =
    process.env.AUTH_PASSWORD ||
    process.env.DOC_SCREENSHOT_USER_PASSWORD ||
    process.env.E2E_TEST_USER_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "Email/password authentication requires AUTH_EMAIL and AUTH_PASSWORD environment variables",
    );
  }

  return new EmailPasswordAuth({
    baseUrl,
    email,
    password,
    vercelBypassToken:
      process.env.VERCEL_BYPASS_SECRET ||
      process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
    loginPath: process.env.AUTH_LOGIN_PATH || "/login",
    loginApiEndpoint: process.env.AUTH_LOGIN_API_ENDPOINT || "/api/auth/login",
  });
}
