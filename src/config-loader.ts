/**
 * Configuration loader for auto-docs
 * Loads and validates docs-config.json files
 */

import * as fs from "fs";
import * as path from "path";
import type {
  AutoDocsConfig,
  CategoryConfig,
  ScreenshotConfigWithCategory,
} from "./types.js";

/** Default configuration file name */
const DEFAULT_CONFIG_FILE = "docs-config.json";

/**
 * Load and validate the auto-docs configuration file
 */
export function loadConfig(configPath?: string): AutoDocsConfig {
  const resolvedPath =
    configPath || path.join(process.cwd(), DEFAULT_CONFIG_FILE);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(
      `Configuration file not found: ${resolvedPath}\n` +
        `Create a docs-config.json file in your project root or specify a path.`,
    );
  }

  const content = fs.readFileSync(resolvedPath, "utf-8");
  let config: unknown;

  try {
    config = JSON.parse(content);
  } catch (error) {
    throw new Error(
      `Failed to parse configuration file: ${resolvedPath}\n` +
        `Ensure it contains valid JSON.`,
    );
  }

  return validateConfig(config);
}

/**
 * Validate the configuration object structure
 */
function validateConfig(config: unknown): AutoDocsConfig {
  if (!config || typeof config !== "object") {
    throw new Error("Configuration must be an object");
  }

  const cfg = config as Record<string, unknown>;

  // Validate app section
  if (!cfg.app || typeof cfg.app !== "object") {
    throw new Error("Configuration must have an 'app' section");
  }
  const app = cfg.app as Record<string, unknown>;
  if (typeof app.name !== "string" || !app.name) {
    throw new Error("app.name is required and must be a string");
  }
  if (typeof app.description !== "string") {
    throw new Error("app.description is required and must be a string");
  }

  // Validate docs section
  if (!cfg.docs || typeof cfg.docs !== "object") {
    throw new Error("Configuration must have a 'docs' section");
  }
  const docs = cfg.docs as Record<string, unknown>;
  if (typeof docs.contentDir !== "string" || !docs.contentDir) {
    throw new Error("docs.contentDir is required and must be a string");
  }
  if (typeof docs.screenshotDir !== "string" || !docs.screenshotDir) {
    throw new Error("docs.screenshotDir is required and must be a string");
  }
  if (!["mdx", "md"].includes(docs.format as string)) {
    throw new Error("docs.format must be 'mdx' or 'md'");
  }

  // Validate git section
  if (!cfg.git || typeof cfg.git !== "object") {
    throw new Error("Configuration must have a 'git' section");
  }
  const git = cfg.git as Record<string, unknown>;
  if (typeof git.baseBranch !== "string" || !git.baseBranch) {
    throw new Error("git.baseBranch is required and must be a string");
  }
  if (typeof git.prTargetBranch !== "string" || !git.prTargetBranch) {
    throw new Error("git.prTargetBranch is required and must be a string");
  }

  // Validate categories
  if (!Array.isArray(cfg.categories)) {
    throw new Error("Configuration must have a 'categories' array");
  }
  if (cfg.categories.length === 0) {
    throw new Error("At least one category must be defined");
  }

  for (let i = 0; i < cfg.categories.length; i++) {
    validateCategory(cfg.categories[i], i);
  }

  // Validate optional auth section if present
  if (cfg.auth !== undefined) {
    validateAuth(cfg.auth);
  }

  return cfg as unknown as AutoDocsConfig;
}

/**
 * Validate a category configuration
 */
function validateCategory(category: unknown, index: number): void {
  if (!category || typeof category !== "object") {
    throw new Error(`Category at index ${index} must be an object`);
  }

  const cat = category as Record<string, unknown>;

  if (typeof cat.name !== "string" || !cat.name) {
    throw new Error(`Category at index ${index}: name is required`);
  }

  if (!Array.isArray(cat.codePaths)) {
    throw new Error(`Category "${cat.name}": codePaths must be an array`);
  }

  if (!Array.isArray(cat.articles)) {
    throw new Error(`Category "${cat.name}": articles must be an array`);
  }

  if (!Array.isArray(cat.screenshots)) {
    throw new Error(`Category "${cat.name}": screenshots must be an array`);
  }

  // Validate screenshots
  for (let i = 0; i < cat.screenshots.length; i++) {
    validateScreenshot(cat.screenshots[i], cat.name as string, i);
  }
}

/**
 * Validate a screenshot configuration
 */
function validateScreenshot(
  screenshot: unknown,
  categoryName: string,
  index: number,
): void {
  if (!screenshot || typeof screenshot !== "object") {
    throw new Error(
      `Category "${categoryName}": screenshot at index ${index} must be an object`,
    );
  }

  const ss = screenshot as Record<string, unknown>;

  if (typeof ss.path !== "string" || !ss.path) {
    throw new Error(
      `Category "${categoryName}": screenshot at index ${index} must have a path`,
    );
  }

  if (typeof ss.name !== "string" || !ss.name) {
    throw new Error(
      `Category "${categoryName}": screenshot at index ${index} must have a name`,
    );
  }
}

/**
 * Validate authentication configuration
 */
function validateAuth(auth: unknown): void {
  if (!auth || typeof auth !== "object") {
    throw new Error("auth must be an object if provided");
  }

  const a = auth as Record<string, unknown>;
  const validMethods = [
    "email-password",
    "api-key",
    "cookie",
    "custom",
    "none",
  ];

  if (!validMethods.includes(a.method as string)) {
    throw new Error(`auth.method must be one of: ${validMethods.join(", ")}`);
  }
}

// =============================================================================
// Helper functions for working with loaded config
// =============================================================================

/**
 * Get all category names from config
 */
export function getAllCategories(config: AutoDocsConfig): string[] {
  return config.categories.map((c) => c.name);
}

/**
 * Get a specific category configuration
 */
export function getCategory(
  config: AutoDocsConfig,
  name: string,
): CategoryConfig | undefined {
  return config.categories.find((c) => c.name === name);
}

/**
 * Find categories affected by changed files
 */
export function findAffectedCategories(
  config: AutoDocsConfig,
  changedFiles: string[],
): string[] {
  const affected = new Set<string>();

  for (const file of changedFiles) {
    for (const category of config.categories) {
      for (const pattern of category.codePaths) {
        if (matchesGlobPattern(file, pattern)) {
          affected.add(category.name);
          break;
        }
      }
    }
  }

  return Array.from(affected);
}

/**
 * Get all screenshots for specified categories
 */
export function getScreenshotsForCategories(
  config: AutoDocsConfig,
  categories: string[],
): ScreenshotConfigWithCategory[] {
  const screenshots: ScreenshotConfigWithCategory[] = [];

  for (const categoryName of categories) {
    const category = getCategory(config, categoryName);
    if (category) {
      for (const ss of category.screenshots) {
        screenshots.push({
          ...ss,
          category: categoryName,
        });
      }
    }
  }

  return screenshots;
}

/**
 * Get all articles for specified categories
 */
export function getArticlesForCategories(
  config: AutoDocsConfig,
  categories: string[],
): Array<{ category: string; slug: string }> {
  const articles: Array<{ category: string; slug: string }> = [];

  for (const categoryName of categories) {
    const category = getCategory(config, categoryName);
    if (category) {
      for (const slug of category.articles) {
        articles.push({ category: categoryName, slug });
      }
    }
  }

  return articles;
}

/**
 * Get the output path for a screenshot
 */
export function getScreenshotOutputPath(
  config: AutoDocsConfig,
  screenshotConfig: ScreenshotConfigWithCategory,
): string {
  return path.join(
    config.docs.screenshotDir,
    screenshotConfig.category,
    `${screenshotConfig.name}.png`,
  );
}

/**
 * Get the public URL path for a screenshot (for use in MDX/Markdown)
 */
export function getScreenshotPublicPath(
  config: AutoDocsConfig,
  screenshotConfig: ScreenshotConfigWithCategory,
): string {
  // Extract the relative path from screenshotDir
  // Assuming screenshotDir is like "./public/screenshots", the public path would be "/screenshots/..."
  const screenshotDir = config.docs.screenshotDir;
  const publicPrefix = screenshotDir
    .replace(/^\.?\/?public/, "")
    .replace(/^\//, "/");
  return `${publicPrefix}/${screenshotConfig.category}/${screenshotConfig.name}.png`;
}

/**
 * Escape regex metacharacters in a string
 */
function escapeRegexChars(str: string): string {
  return str.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Simple glob pattern matching (supports * and **)
 */
function matchesGlobPattern(filePath: string, pattern: string): boolean {
  // Normalize paths
  const normalizedPath = filePath.replace(/\\/g, "/");
  const normalizedPattern = pattern.replace(/\\/g, "/");

  // Convert glob pattern to regex
  const regexPattern = normalizedPattern
    .replace(/\*\*/g, "__DOUBLESTAR__")
    .replace(/\*/g, "__STAR__")
    .split("/")
    .map((segment) => escapeRegexChars(segment))
    .join("\\/")
    .replace(/__STAR__/g, "[^/]*")
    .replace(/__DOUBLESTAR__/g, ".*");

  const regex = new RegExp(`^${regexPattern}`);
  return regex.test(normalizedPath);
}

/**
 * Resolve paths in config relative to project root
 */
export function resolveConfigPaths(
  config: AutoDocsConfig,
  projectRoot: string,
): AutoDocsConfig {
  return {
    ...config,
    docs: {
      ...config.docs,
      contentDir: path.resolve(projectRoot, config.docs.contentDir),
      screenshotDir: path.resolve(projectRoot, config.docs.screenshotDir),
    },
  };
}
