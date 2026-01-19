/**
 * Analyze code changes using Claude API to identify affected documentation.
 * Uses pattern matching as a first pass, then Claude for intelligent analysis.
 */

import Anthropic from "@anthropic-ai/sdk";
import type {
  ChangeAnalysisResult,
  AffectedArticle,
  SuggestedNewArticle,
  RateLimitConfig,
  AutoDocsConfig,
} from "./types.js";
import {
  findAffectedCategories,
  getArticlesForCategories,
} from "./config-loader.js";
import { renderBuiltInTemplate, buildTemplateContext } from "./template.js";

const DEFAULT_RATE_LIMIT: RateLimitConfig = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 10000,
};

/** Default Claude model to use */
const DEFAULT_MODEL = "claude-sonnet-4-20250514";

/**
 * Get the Claude model to use, checking (in order):
 * 1. Config file (ai.model)
 * 2. Environment variable (ANTHROPIC_MODEL)
 * 3. Default model
 */
function getModel(config: AutoDocsConfig): string {
  return config.ai?.model || process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
}

/**
 * Get max tokens for analysis, checking config or using default
 */
function getAnalysisMaxTokens(config: AutoDocsConfig): number {
  return config.ai?.analysisMaxTokens || 4096;
}

/**
 * Analyze code changes to identify which docs need updating.
 * Uses a combination of pattern matching and Claude AI analysis.
 */
export async function analyzeChanges(
  config: AutoDocsConfig,
  gitDiff: string,
  changedFiles: string[],
  maxDiffLines: number = 2000,
): Promise<ChangeAnalysisResult> {
  console.log(`Analyzing ${changedFiles.length} changed files...`);

  // First pass: pattern matching
  const patternMatchedCategories = findAffectedCategories(config, changedFiles);
  console.log(
    `Pattern matching found ${patternMatchedCategories.length} affected categories`,
  );

  if (patternMatchedCategories.length === 0) {
    return {
      affectedCategories: [],
      affectedArticles: [],
      suggestedNewArticles: [],
      changeSummary: "No documentation-related changes detected.",
      needsUpdate: false,
    };
  }

  // Truncate diff if too long
  const truncatedDiff = truncateDiff(gitDiff, maxDiffLines);

  // Second pass: Claude AI analysis for more nuanced understanding
  try {
    const claudeAnalysis = await analyzeWithClaude(
      config,
      truncatedDiff,
      changedFiles,
      patternMatchedCategories,
    );
    return claudeAnalysis;
  } catch (error) {
    console.warn(
      "Claude analysis failed, falling back to pattern matching:",
      error,
    );
    return fallbackToPatternMatching(
      config,
      patternMatchedCategories,
      changedFiles,
    );
  }
}

/**
 * Use Claude API to analyze the diff and provide detailed analysis
 */
async function analyzeWithClaude(
  config: AutoDocsConfig,
  diff: string,
  changedFiles: string[],
  patternMatchedCategories: string[],
): Promise<ChangeAnalysisResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY environment variable is not set");
  }

  const client = new Anthropic({ apiKey });

  // Build template context
  const context = buildTemplateContext(config, {
    diff,
    changedFiles: changedFiles.slice(0, 50), // Limit for prompt size
    patternMatchedCategories,
  });

  // Load and render the analysis prompt
  const prompt = renderBuiltInTemplate("analyze-changes.md", context);

  const response = await callClaudeWithRetry(client, prompt, config);

  // Parse the response
  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Failed to extract JSON from Claude response");
  }

  const analysis = JSON.parse(jsonMatch[0]) as ChangeAnalysisResult;

  // Validate the response
  validateAnalysisResult(analysis, config);

  return analysis;
}

/**
 * Call Claude API with retry logic
 */
async function callClaudeWithRetry(
  client: Anthropic,
  prompt: string,
  docsConfig: AutoDocsConfig,
  rateLimitConfig: RateLimitConfig = DEFAULT_RATE_LIMIT,
): Promise<string> {
  let lastError: Error | null = null;
  const model = getModel(docsConfig);
  const maxTokens = getAnalysisMaxTokens(docsConfig);

  console.log(`Using model: ${model}`);

  for (let attempt = 0; attempt < rateLimitConfig.maxRetries; attempt++) {
    try {
      const response = await client.messages.create({
        model,
        max_tokens: maxTokens,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      });

      const textContent = response.content.find((c) => c.type === "text");
      if (!textContent || textContent.type !== "text") {
        throw new Error("No text content in Claude response");
      }

      return textContent.text;
    } catch (error) {
      lastError = error as Error;
      console.warn(`Claude API attempt ${attempt + 1} failed:`, error);

      if (attempt < rateLimitConfig.maxRetries - 1) {
        const delay = Math.min(
          rateLimitConfig.baseDelay * Math.pow(2, attempt),
          rateLimitConfig.maxDelay,
        );
        console.log(`Retrying in ${delay}ms...`);
        await sleep(delay);
      }
    }
  }

  throw lastError || new Error("Claude API call failed after retries");
}

/**
 * Validate and normalize the analysis result structure
 */
function validateAnalysisResult(
  result: ChangeAnalysisResult,
  config: AutoDocsConfig,
): void {
  if (typeof result.needsUpdate !== "boolean") {
    throw new Error("Invalid analysis result: needsUpdate must be boolean");
  }

  if (!Array.isArray(result.affectedCategories)) {
    throw new Error(
      "Invalid analysis result: affectedCategories must be array",
    );
  }

  if (!Array.isArray(result.affectedArticles)) {
    throw new Error("Invalid analysis result: affectedArticles must be array");
  }

  // Get valid categories from config
  const validCategories = new Set(config.categories.map((c) => c.name));

  // Filter to only valid categories
  result.affectedCategories = result.affectedCategories.filter((cat) =>
    validCategories.has(cat),
  );

  for (const article of result.affectedArticles) {
    if (!article.category || !article.slug || !article.reason) {
      throw new Error("Invalid article in analysis result");
    }

    // Normalize relevantChanges
    if (!Array.isArray(article.relevantChanges)) {
      article.relevantChanges = [];
    } else {
      article.relevantChanges = article.relevantChanges
        .filter((change): change is string => typeof change === "string")
        .slice(0, 10);
    }
  }

  // Filter articles to only those in valid categories
  result.affectedArticles = result.affectedArticles.filter((article) =>
    validCategories.has(article.category),
  );

  // Normalize suggestedNewArticles
  if (!Array.isArray(result.suggestedNewArticles)) {
    result.suggestedNewArticles = [];
  } else {
    result.suggestedNewArticles = result.suggestedNewArticles
      .filter(
        (suggestion): suggestion is SuggestedNewArticle =>
          typeof suggestion === "object" &&
          suggestion !== null &&
          typeof suggestion.category === "string" &&
          typeof suggestion.suggestedSlug === "string" &&
          typeof suggestion.suggestedTitle === "string" &&
          typeof suggestion.rationale === "string" &&
          validCategories.has(suggestion.category),
      )
      .map((suggestion) => ({
        ...suggestion,
        suggestedTopics: Array.isArray(suggestion.suggestedTopics)
          ? suggestion.suggestedTopics
              .filter((t): t is string => typeof t === "string")
              .slice(0, 10)
          : [],
      }))
      .slice(0, 5);
  }
}

/**
 * Fallback to simple pattern matching when Claude fails
 */
function fallbackToPatternMatching(
  config: AutoDocsConfig,
  categories: string[],
  changedFiles: string[],
): ChangeAnalysisResult {
  const articles = getArticlesForCategories(config, categories);
  const affectedArticles: AffectedArticle[] = articles.map((a) => ({
    category: a.category,
    slug: a.slug,
    reason: "Pattern matching detected changes in related code paths",
    priority: 2,
    relevantChanges: changedFiles.slice(0, 5),
  }));

  return {
    affectedCategories: categories,
    affectedArticles,
    suggestedNewArticles: [],
    changeSummary: `Pattern matching detected changes affecting ${categories.length} documentation categories. Manual review recommended.`,
    needsUpdate: categories.length > 0,
  };
}

/**
 * Truncate diff to a maximum number of lines
 */
function truncateDiff(diff: string, maxLines: number): string {
  const lines = diff.split("\n");
  if (lines.length <= maxLines) {
    return diff;
  }

  console.log(`Truncating diff from ${lines.length} to ${maxLines} lines`);
  return lines.slice(0, maxLines).join("\n") + "\n\n[... diff truncated ...]";
}

/**
 * Sleep helper for retry logic
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Validate git ref to prevent command injection
 */
function isValidGitRef(ref: string): boolean {
  const validRefPattern = /^[a-zA-Z0-9_\-./]+$/;
  const dangerousPatterns = /[;&|`$(){}[\]<>!'"\\]/;

  return (
    ref.length > 0 &&
    ref.length <= 256 &&
    validRefPattern.test(ref) &&
    !dangerousPatterns.test(ref) &&
    !ref.includes("..")
  );
}

/**
 * Get git diff between two refs
 */
export async function getGitDiff(
  baseRef: string,
  headRef: string,
): Promise<{ diff: string; changedFiles: string[] }> {
  const { execFileSync } = await import("child_process");

  // Validate refs to prevent command injection
  if (!isValidGitRef(baseRef)) {
    throw new Error(`Invalid git ref: ${baseRef}`);
  }
  if (!isValidGitRef(headRef)) {
    throw new Error(`Invalid git ref: ${headRef}`);
  }

  try {
    // Get the diff using execFileSync with argument array (safe from injection)
    const diff = execFileSync("git", ["diff", `${baseRef}...${headRef}`], {
      encoding: "utf-8",
      maxBuffer: 10 * 1024 * 1024, // 10MB buffer
    });

    // Get list of changed files
    const changedFilesRaw = execFileSync(
      "git",
      ["diff", "--name-only", `${baseRef}...${headRef}`],
      { encoding: "utf-8" },
    );
    const changedFiles = changedFilesRaw
      .split("\n")
      .filter((f) => f.trim().length > 0);

    return { diff, changedFiles };
  } catch (error) {
    console.error("Failed to get git diff:", error);
    throw error;
  }
}
