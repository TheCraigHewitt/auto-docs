/**
 * Screenshot capture using Playwright.
 * Uses pluggable auth providers for different authentication methods.
 */

import { chromium, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";
import type {
  ScreenshotConfigWithCategory,
  ScreenshotResult,
  AutoDocsConfig,
} from "./types.js";
import {
  getScreenshotOutputPath,
  getScreenshotsForCategories,
} from "./config-loader.js";
import {
  AuthProvider,
  NoAuth,
  createAuthProvider,
  getAuthMethodFromEnv,
} from "./auth/index.js";

// Default viewport for screenshots
const DEFAULT_VIEWPORT = {
  width: 1440,
  height: 900,
};

/**
 * Capture screenshots for documentation.
 * Authenticates using the provided auth provider and captures specified pages.
 */
export async function captureScreenshots(
  config: AutoDocsConfig,
  screenshotConfigs: ScreenshotConfigWithCategory[],
  authProvider?: AuthProvider,
): Promise<ScreenshotResult[]> {
  if (screenshotConfigs.length === 0) {
    console.log("No screenshots to capture");
    return [];
  }

  console.log(`Capturing ${screenshotConfigs.length} screenshots...`);

  const outputDir = config.docs.screenshotDir;

  // Ensure output directories exist
  const categories = [...new Set(screenshotConfigs.map((c) => c.category))];
  for (const category of categories) {
    const categoryDir = path.join(outputDir, category);
    if (!fs.existsSync(categoryDir)) {
      fs.mkdirSync(categoryDir, { recursive: true });
    }
  }

  const browser = await chromium.launch({ headless: true });

  try {
    const context = await browser.newContext({
      viewport: DEFAULT_VIEWPORT,
      deviceScaleFactor: 2, // Retina quality
    });

    const page = await context.newPage();

    // Get staging URL from environment
    const stagingUrl = getStagingUrl();

    // Initialize auth provider if not provided
    const auth = authProvider || createAuthProviderFromEnvWithUrl(stagingUrl);

    // Authenticate if needed
    if (auth && !(auth instanceof NoAuth)) {
      try {
        // Verify user exists if supported
        if (auth.verifyUserExists) {
          const exists = await auth.verifyUserExists();
          if (!exists) {
            console.warn(
              "Auth verification failed - user may not exist. Continuing anyway...",
            );
          }
        }

        await auth.authenticate(page);
      } catch (error) {
        console.error("Authentication failed:", error);
        throw error;
      }
    }

    // Capture each screenshot
    const results: ScreenshotResult[] = [];

    for (const ssConfig of screenshotConfigs) {
      const result = await captureScreenshot(
        page,
        ssConfig,
        config,
        stagingUrl,
      );
      results.push(result);
    }

    return results;
  } finally {
    await browser.close();
  }
}

/**
 * Capture a single screenshot
 */
async function captureScreenshot(
  page: Page,
  ssConfig: ScreenshotConfigWithCategory,
  config: AutoDocsConfig,
  baseUrl: string,
): Promise<ScreenshotResult> {
  const bypassToken =
    process.env.VERCEL_BYPASS_SECRET ||
    process.env.VERCEL_AUTOMATION_BYPASS_SECRET;

  try {
    // Build URL with bypass if available
    let url = `${baseUrl}${ssConfig.path}`;
    if (bypassToken) {
      const separator = url.includes("?") ? "&" : "?";
      url += `${separator}x-vercel-protection-bypass=${bypassToken}`;
    }

    console.log(`Capturing screenshot: ${ssConfig.name} from ${ssConfig.path}`);

    // Set viewport to config dimensions if specified
    const viewportWidth = ssConfig.width || DEFAULT_VIEWPORT.width;
    const viewportHeight = ssConfig.height || DEFAULT_VIEWPORT.height;
    await page.setViewportSize({
      width: viewportWidth,
      height: viewportHeight,
    });

    // Navigate to page
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });

    // Wait for specific selector if specified
    if (ssConfig.waitForSelector) {
      try {
        await page.waitForSelector(ssConfig.waitForSelector, {
          timeout: 10000,
        });
      } catch {
        console.warn(
          `Selector ${ssConfig.waitForSelector} not found, continuing anyway`,
        );
      }
    }

    // Additional delay if specified
    if (ssConfig.delay) {
      await page.waitForTimeout(ssConfig.delay);
    }

    // Capture screenshot
    const outputPath = getScreenshotOutputPath(config, ssConfig);

    // Ensure directory exists
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (ssConfig.fullPage) {
      await page.screenshot({ path: outputPath, fullPage: true });
    } else {
      await page.screenshot({
        path: outputPath,
        clip: {
          x: 0,
          y: 0,
          width: viewportWidth,
          height: viewportHeight,
        },
      });
    }

    console.log(`  Saved: ${outputPath}`);

    return {
      path: outputPath,
      success: true,
      config: ssConfig,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`  Failed to capture ${ssConfig.name}: ${errorMessage}`);

    return {
      path: "",
      success: false,
      error: errorMessage,
      config: ssConfig,
    };
  }
}

/**
 * Capture screenshots for specific categories only
 */
export async function captureScreenshotsForCategories(
  config: AutoDocsConfig,
  categories: string[],
  authProvider?: AuthProvider,
): Promise<ScreenshotResult[]> {
  const filteredConfigs = getScreenshotsForCategories(config, categories);
  return captureScreenshots(config, filteredConfigs, authProvider);
}

/**
 * Get the staging URL from environment variables
 */
function getStagingUrl(): string {
  return (
    process.env.STAGING_URL ||
    process.env.DOCS_STAGING_URL ||
    process.env.E2E_BASE_URL ||
    ""
  );
}

/**
 * Create an auth provider from environment variables with the given base URL
 */
function createAuthProviderFromEnvWithUrl(baseUrl: string): AuthProvider {
  if (!baseUrl) {
    console.warn(
      "No staging URL configured - screenshots will be skipped or may fail",
    );
    return new NoAuth();
  }

  const method = getAuthMethodFromEnv();
  return createAuthProvider(method, baseUrl);
}

/**
 * Check if screenshots are configured and possible
 */
export function canCaptureScreenshots(config: AutoDocsConfig): {
  possible: boolean;
  reason?: string;
} {
  const stagingUrl = getStagingUrl();

  if (!stagingUrl) {
    return {
      possible: false,
      reason:
        "No staging URL configured. Set STAGING_URL or DOCS_STAGING_URL environment variable.",
    };
  }

  const totalScreenshots = config.categories.reduce(
    (sum, cat) => sum + cat.screenshots.length,
    0,
  );

  if (totalScreenshots === 0) {
    return {
      possible: false,
      reason: "No screenshots configured in any category.",
    };
  }

  return { possible: true };
}
