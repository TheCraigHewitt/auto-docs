/**
 * API Key authentication provider
 * Adds API key to headers for all requests
 */

import type { Page } from "playwright";
import type { AuthProvider } from "./types.js";

export interface ApiKeyAuthOptions {
  /** Base URL of the application */
  baseUrl: string;
  /** API key value */
  apiKey: string;
  /** Header name (default: "Authorization") */
  headerName?: string;
  /** Header value format - use {key} as placeholder (default: "Bearer {key}") */
  headerFormat?: string;
  /** Additional headers to set */
  additionalHeaders?: Record<string, string>;
}

/**
 * API Key authentication provider
 * Sets API key header on all requests via route interception
 */
export class ApiKeyAuth implements AuthProvider {
  name = "api-key";
  private options: Required<Pick<ApiKeyAuthOptions, "baseUrl" | "apiKey">> &
    ApiKeyAuthOptions;

  constructor(options: ApiKeyAuthOptions) {
    if (!options.baseUrl) {
      throw new Error("ApiKeyAuth: baseUrl is required");
    }
    if (!options.apiKey) {
      throw new Error("ApiKeyAuth: apiKey is required");
    }

    this.options = {
      headerName: "Authorization",
      headerFormat: "Bearer {key}",
      ...options,
    };
  }

  async authenticate(page: Page): Promise<void> {
    const { baseUrl, apiKey, headerName, headerFormat, additionalHeaders } =
      this.options;

    console.log(`Setting up API key authentication for ${baseUrl}...`);

    // Format the header value
    const headerValue = headerFormat!.replace("{key}", apiKey);

    // Intercept all requests and add the auth header
    await page.route("**/*", async (route) => {
      const headers = {
        ...route.request().headers(),
        [headerName!]: headerValue,
        ...additionalHeaders,
      };

      await route.continue({ headers });
    });

    // Navigate to base URL to verify authentication
    await page.goto(baseUrl, {
      timeout: 30000,
      waitUntil: "domcontentloaded",
    });

    console.log("API key authentication configured");
  }
}

/**
 * Create an ApiKeyAuth provider from environment variables
 */
export function createApiKeyAuthFromEnv(baseUrl: string): ApiKeyAuth {
  const apiKey = process.env.AUTH_API_KEY;

  if (!apiKey) {
    throw new Error(
      "API key authentication requires AUTH_API_KEY environment variable",
    );
  }

  return new ApiKeyAuth({
    baseUrl,
    apiKey,
    headerName: process.env.AUTH_API_KEY_HEADER || "Authorization",
    headerFormat: process.env.AUTH_API_KEY_FORMAT || "Bearer {key}",
  });
}
