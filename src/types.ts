/**
 * Types for the auto-docs self-updating documentation system
 */

import type { Page } from "playwright";

// =============================================================================
// Configuration Types
// =============================================================================

/** Application configuration */
export interface AppConfig {
  /** Application name (used in prompts) */
  name: string;
  /** Brief description of the application (used in prompts) */
  description: string;
}

/** Documentation output configuration */
export interface DocsConfig {
  /** Directory containing documentation content */
  contentDir: string;
  /** Directory for screenshots */
  screenshotDir: string;
  /** Documentation format */
  format: "mdx" | "md";
}

/** Git configuration */
export interface GitConfig {
  /** Base branch for comparisons (e.g., "main") */
  baseBranch: string;
  /** Head branch for comparisons (e.g., "develop") */
  headBranch?: string;
  /** Target branch for PRs */
  prTargetBranch: string;
}

/** Screenshot configuration for a page */
export interface ScreenshotConfig {
  /** URL path to capture (relative to base URL) */
  path: string;
  /** Name for the screenshot file (without extension) */
  name: string;
  /** Optional selector to wait for before capturing */
  waitForSelector?: string;
  /** Optional delay in ms after page load */
  delay?: number;
  /** Optional viewport width override */
  width?: number;
  /** Optional viewport height override */
  height?: number;
  /** Whether to capture full page */
  fullPage?: boolean;
}

/** A documentation category with its mapping configuration */
export interface CategoryConfig {
  /** Category slug (e.g., "getting-started") */
  name: string;
  /** Glob patterns for code paths that affect this category */
  codePaths: string[];
  /** Article slugs in this category */
  articles: string[];
  /** Screenshots to capture for this category */
  screenshots: ScreenshotConfig[];
}

/** Authentication method type */
export type AuthMethod =
  | "email-password"
  | "api-key"
  | "cookie"
  | "custom"
  | "none";

/** AI provider configuration */
export interface AIConfig {
  /** Claude model to use (default: "claude-sonnet-4-20250514") */
  model?: string;
  /** Maximum tokens for analysis (default: 4096) */
  analysisMaxTokens?: number;
  /** Maximum tokens for content generation (default: 8192) */
  generationMaxTokens?: number;
}

/** Authentication configuration */
export interface AuthConfig {
  /** Authentication method */
  method: AuthMethod;
  /** Login page URL path (for email-password auth) */
  loginPath?: string;
  /** API login endpoint (for email-password auth) */
  loginApiEndpoint?: string;
  /** Email field name/selector (for email-password auth) */
  emailField?: string;
  /** Password field name/selector (for email-password auth) */
  passwordField?: string;
  /** Header name for API key auth */
  apiKeyHeader?: string;
  /** Cookie name for cookie auth */
  cookieName?: string;
  /** Selector to wait for after successful authentication */
  successSelector?: string;
  /** URL pattern to verify successful authentication */
  successUrlPattern?: string;
}

/** Complete auto-docs configuration file structure */
export interface AutoDocsConfig {
  /** Application metadata */
  app: AppConfig;
  /** Documentation settings */
  docs: DocsConfig;
  /** Git workflow settings */
  git: GitConfig;
  /** AI provider settings (optional) */
  ai?: AIConfig;
  /** Authentication settings (optional, for screenshots) */
  auth?: AuthConfig;
  /** Documentation categories */
  categories: CategoryConfig[];
}

// =============================================================================
// Analysis Types
// =============================================================================

/** Result of analyzing code changes to determine affected docs */
export interface ChangeAnalysisResult {
  /** List of doc categories affected by the changes */
  affectedCategories: string[];
  /** Specific articles that should be updated */
  affectedArticles: AffectedArticle[];
  /** Suggested new articles that don't exist yet (require manual approval) */
  suggestedNewArticles: SuggestedNewArticle[];
  /** Brief summary of the changes */
  changeSummary: string;
  /** Whether any docs need updating */
  needsUpdate: boolean;
}

/** An article that needs to be updated */
export interface AffectedArticle {
  /** Category slug (e.g., "getting-started") */
  category: string;
  /** Article slug (e.g., "quickstart") */
  slug: string;
  /** Reason this article is affected */
  reason: string;
  /** Priority of the update (1 = highest) */
  priority: 1 | 2 | 3;
  /** Relevant code changes that affect this article */
  relevantChanges: string[];
}

/** A suggestion for a new article that should be created (requires manual approval) */
export interface SuggestedNewArticle {
  /** Suggested category for the new article */
  category: string;
  /** Suggested slug for the new article */
  suggestedSlug: string;
  /** Suggested title for the new article */
  suggestedTitle: string;
  /** Why this new article would be useful */
  rationale: string;
  /** What the article should cover */
  suggestedTopics: string[];
}

// =============================================================================
// Screenshot Types
// =============================================================================

/** Extended screenshot config with category context */
export interface ScreenshotConfigWithCategory extends ScreenshotConfig {
  /** The category this screenshot belongs to */
  category: string;
}

/** Result of a screenshot capture operation */
export interface ScreenshotResult {
  /** Path to the saved screenshot */
  path: string;
  /** Whether the capture was successful */
  success: boolean;
  /** Error message if capture failed */
  error?: string;
  /** The config used for this screenshot */
  config: ScreenshotConfigWithCategory;
}

// =============================================================================
// Document Generation Types
// =============================================================================

/** Generated doc content for an article */
export interface GeneratedDocContent {
  /** Article slug */
  slug: string;
  /** Category slug */
  category: string;
  /** The generated MDX/Markdown content */
  content: string;
  /** Paths to screenshots used in this doc */
  screenshotPaths: string[];
  /** Whether generation was successful */
  success: boolean;
  /** Error message if generation failed */
  error?: string;
}

// =============================================================================
// Runtime Types
// =============================================================================

/** Configuration for the doc update process */
export interface UpdateDocsRuntimeConfig {
  /** Base URL for staging site (for screenshots) */
  stagingUrl?: string;
  /** Git diff content to analyze */
  gitDiff: string;
  /** List of changed files */
  changedFiles: string[];
  /** Maximum number of diff lines to analyze */
  maxDiffLines: number;
  /** Whether to run in dry-run mode (no actual changes) */
  dryRun: boolean;
  /** The loaded configuration */
  config: AutoDocsConfig;
}

/** Overall result of the doc update process */
export interface UpdateDocsResult {
  /** Whether any docs were updated */
  docsUpdated: boolean;
  /** Articles that were updated */
  updatedArticles: GeneratedDocContent[];
  /** Screenshots that were captured */
  capturedScreenshots: ScreenshotResult[];
  /** Analysis of what changed */
  analysis: ChangeAnalysisResult;
  /** Suggested new articles (not created, for manual review) */
  suggestedNewArticles: SuggestedNewArticle[];
  /** Any errors that occurred */
  errors: string[];
  /** Summary for PR description */
  prSummary: string;
}

/** Rate limit configuration for API calls */
export interface RateLimitConfig {
  /** Maximum retries */
  maxRetries: number;
  /** Base delay in ms between retries */
  baseDelay: number;
  /** Maximum delay in ms */
  maxDelay: number;
}

// =============================================================================
// Auth Provider Types
// =============================================================================

/** Authentication provider interface */
export interface AuthProvider {
  /** Authenticate the Playwright page */
  authenticate(page: Page): Promise<void>;
  /** Optional: Verify the user exists before attempting auth */
  verifyUserExists?(): Promise<boolean>;
}

/** Configuration for email/password authentication */
export interface EmailPasswordAuthOptions {
  /** Base URL of the application */
  baseUrl: string;
  /** Email address */
  email: string;
  /** Password */
  password: string;
  /** Login page path (default: "/login") */
  loginPath?: string;
  /** Login API endpoint (default: "/api/auth/login") */
  loginApiEndpoint?: string;
  /** Vercel bypass token for protected deployments */
  vercelBypassToken?: string;
  /** URL pattern to verify successful auth (default: /(dashboard|home)/) */
  successUrlPattern?: RegExp;
}

/** Configuration for API key authentication */
export interface ApiKeyAuthOptions {
  /** Base URL of the application */
  baseUrl: string;
  /** API key value */
  apiKey: string;
  /** Header name (default: "Authorization") */
  headerName?: string;
  /** Header value format (default: "Bearer {key}") */
  headerFormat?: string;
}

/** Configuration for cookie authentication */
export interface CookieAuthOptions {
  /** Base URL of the application */
  baseUrl: string;
  /** Cookies to set */
  cookies: Array<{
    name: string;
    value: string;
    domain?: string;
    path?: string;
    secure?: boolean;
    httpOnly?: boolean;
  }>;
}

/** Configuration for custom authentication */
export interface CustomAuthOptions {
  /** Custom authentication function */
  authenticate: (page: Page) => Promise<void>;
  /** Optional verification function */
  verifyUserExists?: () => Promise<boolean>;
}
