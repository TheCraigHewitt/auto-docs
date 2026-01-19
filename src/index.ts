/**
 * auto-docs: Self-Updating Documentation System
 *
 * Orchestrates the process of updating documentation based on code changes:
 * 1. Loads configuration from docs-config.json
 * 2. Analyzes git diff to identify affected doc categories
 * 3. Captures screenshots using Playwright
 * 4. Generates updated content using Claude
 * 5. Creates files for PR review
 */

import * as path from "path";
import type {
  AutoDocsConfig,
  UpdateDocsResult,
  UpdateDocsRuntimeConfig,
  ScreenshotResult,
} from "./types.js";
import {
  loadConfig,
  resolveConfigPaths,
  getScreenshotsForCategories,
} from "./config-loader.js";
import { analyzeChanges, getGitDiff } from "./analyze-changes.js";
import {
  captureScreenshots,
  canCaptureScreenshots,
} from "./screenshot-capture.js";
import {
  generateDocs,
  writeGeneratedDocs,
  createPrSummary,
} from "./generate-docs.js";
import type { AuthProvider } from "./auth/index.js";

// Re-export types and utilities for library consumers
export type {
  AutoDocsConfig,
  UpdateDocsResult,
  UpdateDocsRuntimeConfig,
  ChangeAnalysisResult,
  AffectedArticle,
  SuggestedNewArticle,
  ScreenshotConfig,
  ScreenshotConfigWithCategory,
  ScreenshotResult,
  GeneratedDocContent,
  CategoryConfig,
  AuthMethod,
  AuthConfig,
} from "./types.js";

export {
  loadConfig,
  resolveConfigPaths,
  findAffectedCategories,
  getScreenshotsForCategories,
  getArticlesForCategories,
} from "./config-loader.js";

export { analyzeChanges, getGitDiff } from "./analyze-changes.js";
export {
  generateDocs,
  writeGeneratedDocs,
  createPrSummary,
} from "./generate-docs.js";
export {
  captureScreenshots,
  captureScreenshotsForCategories,
  canCaptureScreenshots,
} from "./screenshot-capture.js";
export {
  AuthProvider,
  EmailPasswordAuth,
  ApiKeyAuth,
  CookieAuth,
  NoAuth,
  CustomAuth,
  createAuthProvider,
  getAuthMethodFromEnv,
} from "./auth/index.js";
export {
  loadTemplate,
  loadBuiltInTemplate,
  renderTemplate,
  renderBuiltInTemplate,
  buildTemplateContext,
} from "./template.js";

/** Options for the updateDocs function */
export interface UpdateDocsOptions {
  /** Path to the config file (default: ./docs-config.json) */
  configPath?: string;
  /** Override the git diff (useful for testing) */
  gitDiff?: string;
  /** Override changed files list (useful for testing) */
  changedFiles?: string[];
  /** Maximum number of diff lines to analyze */
  maxDiffLines?: number;
  /** Run in dry-run mode (no file writes) */
  dryRun?: boolean;
  /** Custom auth provider for screenshots */
  authProvider?: AuthProvider;
  /** Skip screenshots even if configured */
  skipScreenshots?: boolean;
  /** Project root directory (default: process.cwd()) */
  projectRoot?: string;
}

/**
 * Main entry point for the doc update process
 */
export async function updateDocs(
  options: UpdateDocsOptions = {},
): Promise<UpdateDocsResult> {
  const startTime = Date.now();
  console.log("=".repeat(60));
  console.log("auto-docs: Self-Updating Documentation System");
  console.log("=".repeat(60));

  const errors: string[] = [];
  const projectRoot = options.projectRoot || process.cwd();

  // Step 1: Load configuration
  console.log("\n[Step 1/5] Loading configuration...");
  let config: AutoDocsConfig;
  try {
    config = loadConfig(options.configPath);
    config = resolveConfigPaths(config, projectRoot);
    console.log(`  Loaded config for: ${config.app.name}`);
    console.log(`  Categories: ${config.categories.length}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`  ERROR: Failed to load config: ${errorMessage}`);
    return {
      docsUpdated: false,
      updatedArticles: [],
      capturedScreenshots: [],
      analysis: {
        affectedCategories: [],
        affectedArticles: [],
        suggestedNewArticles: [],
        changeSummary: "Configuration error",
        needsUpdate: false,
      },
      suggestedNewArticles: [],
      errors: [`Configuration error: ${errorMessage}`],
      prSummary: "Failed to load configuration.",
    };
  }

  // Step 2: Get git diff if not provided
  console.log("\n[Step 2/5] Getting git diff...");
  let gitDiff = options.gitDiff || "";
  let changedFiles = options.changedFiles || [];

  if (!gitDiff || changedFiles.length === 0) {
    const baseRef = process.env.GIT_DIFF_BASE || config.git.baseBranch;
    const headRef = config.git.headBranch || "HEAD";

    console.log(`  Comparing ${baseRef} to ${headRef}...`);

    try {
      const diffResult = await getGitDiff(baseRef, headRef);
      gitDiff = diffResult.diff;
      changedFiles = diffResult.changedFiles;
      console.log(`  Found ${changedFiles.length} changed files`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      console.error(`  ERROR: Failed to get git diff: ${errorMessage}`);
      errors.push(`Git diff failed: ${errorMessage}`);

      // Check if this is a legitimate "no diff" scenario
      if (
        errorMessage.includes("unknown revision") ||
        errorMessage.includes("bad revision")
      ) {
        console.log(
          "  Branches may not exist or be in sync - treating as no changes",
        );
        gitDiff = "";
        changedFiles = [];
      } else {
        throw error;
      }
    }
  }

  // Step 3: Analyze changes
  console.log("\n[Step 3/5] Analyzing changes...");
  const maxDiffLines = options.maxDiffLines || 2000;
  const analysis = await analyzeChanges(
    config,
    gitDiff,
    changedFiles,
    maxDiffLines,
  );

  if (!analysis.needsUpdate) {
    console.log("  No documentation updates needed");
    return {
      docsUpdated: false,
      updatedArticles: [],
      capturedScreenshots: [],
      analysis,
      suggestedNewArticles: [],
      errors: [],
      prSummary: "No documentation changes needed.",
    };
  }

  console.log(
    `  Found ${analysis.affectedCategories.length} affected categories`,
  );
  console.log(`  Found ${analysis.affectedArticles.length} articles to update`);
  console.log(`  Summary: ${analysis.changeSummary}`);

  // Step 4: Capture screenshots (if enabled)
  console.log("\n[Step 4/5] Capturing screenshots...");
  let screenshotResults: ScreenshotResult[] = [];

  if (options.skipScreenshots) {
    console.log("  Screenshots skipped (--skip-screenshots flag)");
  } else {
    const screenshotCheck = canCaptureScreenshots(config);
    if (!screenshotCheck.possible) {
      console.log(`  Skipping screenshots: ${screenshotCheck.reason}`);
    } else {
      const screenshotConfigs = getScreenshotsForCategories(
        config,
        analysis.affectedCategories,
      );

      if (screenshotConfigs.length === 0) {
        console.log("  No screenshots configured for affected categories");
      } else {
        try {
          screenshotResults = await captureScreenshots(
            config,
            screenshotConfigs,
            options.authProvider,
          );

          const successCount = screenshotResults.filter(
            (s) => s.success,
          ).length;
          const failCount = screenshotResults.filter((s) => !s.success).length;
          console.log(
            `  Captured ${successCount} screenshots, ${failCount} failed`,
          );

          for (const result of screenshotResults) {
            if (!result.success) {
              errors.push(`Screenshot ${result.config.name}: ${result.error}`);
            }
          }
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          console.error(`  Screenshot capture failed: ${errorMessage}`);
          errors.push(`Screenshot capture failed: ${errorMessage}`);
        }
      }
    }
  }

  // Step 5: Generate updated documentation
  console.log("\n[Step 5/5] Generating documentation...");

  // Build diff snippets for each relevant change
  const diffSnippets: Record<string, string> = {};
  for (const article of analysis.affectedArticles) {
    for (const change of article.relevantChanges) {
      if (!diffSnippets[change]) {
        diffSnippets[change] = change;
      }
    }
  }

  const generatedDocs = await generateDocs(
    config,
    analysis.affectedArticles,
    screenshotResults,
    diffSnippets,
  );

  const successCount = generatedDocs.filter((d) => d.success).length;
  const failCount = generatedDocs.filter((d) => !d.success).length;
  console.log(`  Generated ${successCount} articles, ${failCount} failed`);

  for (const doc of generatedDocs) {
    if (!doc.success) {
      errors.push(`Article ${doc.category}/${doc.slug}: ${doc.error}`);
    }
  }

  // Write files unless dry run
  const dryRun = options.dryRun || process.env.DRY_RUN === "true";
  if (!dryRun) {
    console.log("\nWriting files...");
    const { written, errors: writeErrors } = await writeGeneratedDocs(
      config,
      generatedDocs,
    );
    console.log(`  Wrote ${written.length} files`);
    errors.push(...writeErrors);
  } else {
    console.log("\n[DRY RUN] Skipping file writes");
  }

  // Generate PR summary
  const prSummary = createPrSummary(
    generatedDocs,
    screenshotResults,
    analysis.suggestedNewArticles,
  );

  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log("\n" + "=".repeat(60));
  console.log(`Documentation update complete in ${duration}s`);
  console.log("=".repeat(60));

  return {
    docsUpdated: successCount > 0,
    updatedArticles: generatedDocs,
    capturedScreenshots: screenshotResults,
    analysis,
    suggestedNewArticles: analysis.suggestedNewArticles,
    errors,
    prSummary,
  };
}
