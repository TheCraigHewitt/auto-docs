/**
 * Cookie authentication provider
 * Sets pre-configured cookies for authentication
 */

import type { Page, Cookie } from "playwright";
import type { AuthProvider } from "./types.js";

export interface CookieAuthOptions {
  /** Base URL of the application */
  baseUrl: string;
  /** Cookies to set */
  cookies: Cookie[];
}

/**
 * Cookie authentication provider
 * Sets pre-configured cookies directly in the browser context
 */
export class CookieAuth implements AuthProvider {
  name = "cookie";
  private options: CookieAuthOptions;

  constructor(options: CookieAuthOptions) {
    if (!options.baseUrl) {
      throw new Error("CookieAuth: baseUrl is required");
    }
    if (!options.cookies || options.cookies.length === 0) {
      throw new Error("CookieAuth: at least one cookie is required");
    }

    this.options = options;
  }

  async authenticate(page: Page): Promise<void> {
    const { baseUrl, cookies } = this.options;

    console.log(`Setting up cookie authentication for ${baseUrl}...`);

    // Get the browser context from the page
    const context = page.context();

    // Extract domain from base URL for cookies that don't specify one
    const url = new URL(baseUrl);
    const defaultDomain = url.hostname;

    // Normalize cookies and add default domain if not specified
    const normalizedCookies: Cookie[] = cookies.map((cookie) => ({
      ...cookie,
      domain: cookie.domain || defaultDomain,
      path: cookie.path || "/",
    }));

    // Set all cookies
    await context.addCookies(normalizedCookies);

    // Navigate to base URL to verify cookies are working
    await page.goto(baseUrl, {
      timeout: 30000,
      waitUntil: "domcontentloaded",
    });

    console.log(
      `Cookie authentication configured (${cookies.length} cookies set)`,
    );
  }
}

/**
 * Create a CookieAuth provider from environment variables
 * Expects cookies in JSON format: AUTH_COOKIES='[{"name":"session","value":"abc123"}]'
 */
export function createCookieAuthFromEnv(baseUrl: string): CookieAuth {
  const cookiesJson = process.env.AUTH_COOKIES;

  if (!cookiesJson) {
    throw new Error(
      "Cookie authentication requires AUTH_COOKIES environment variable (JSON array)",
    );
  }

  let cookies: Cookie[];
  try {
    cookies = JSON.parse(cookiesJson);
    if (!Array.isArray(cookies)) {
      throw new Error("AUTH_COOKIES must be a JSON array");
    }
  } catch (error) {
    throw new Error(
      `Failed to parse AUTH_COOKIES: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return new CookieAuth({ baseUrl, cookies });
}
