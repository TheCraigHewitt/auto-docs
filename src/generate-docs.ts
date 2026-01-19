/**
 * Generate updated documentation content using Claude API.
 * Maintains existing article format and style while incorporating changes.
 */

import Anthropic from "@anthropic-ai/sdk";
import * as fs from "fs";
import * as path from "path";
import matter from "gray-matter";
import type {
  AffectedArticle,
  GeneratedDocContent,
  ScreenshotResult,
  RateLimitConfig,
  SuggestedNewArticle,
  AutoDocsConfig,
} from "./types.js";
import { getScreenshotPublicPath } from "./config-loader.js";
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
 * Get max tokens for generation, checking config or using default
 */
function getGenerationMaxTokens(config: AutoDocsConfig): number {
  return config.ai?.generationMaxTokens || 8192;
}

/**
 * Validate and sanitize a path component (category or slug) to prevent path traversal.
 */
function isValidPathComponent(component: string): boolean {
  if (!component || component.length === 0 || component.length > 100) {
    return false;
  }

  const safePattern = /^[a-zA-Z0-9_-]+$/;
  if (!safePattern.test(component)) {
    return false;
  }

  if (
    component.includes("..") ||
    component.includes("/") ||
    component.includes("\\")
  ) {
    return false;
  }

  return true;
}

/**
 * Verify the resolved path is within the allowed base directory.
 */
function isPathWithinDirectory(filePath: string, baseDir: string): boolean {
  const resolvedPath = path.resolve(filePath);
  const resolvedBase = path.resolve(baseDir);
  return resolvedPath.startsWith(resolvedBase + path.sep);
}

/**
 * Generate updated content for affected articles
 */
export async function generateDocs(
  config: AutoDocsConfig,
  affectedArticles: AffectedArticle[],
  screenshots: ScreenshotResult[],
  diffSnippets: Record<string, string>,
): Promise<GeneratedDocContent[]> {
  if (affectedArticles.length === 0) {
    console.log("No articles to update");
    return [];
  }

  console.log(`Generating content for ${affectedArticles.length} articles...`);

  const results: GeneratedDocContent[] = [];

  for (const article of affectedArticles) {
    const result = await generateArticleContent(
      config,
      article,
      screenshots.filter((s) => s.config.category === article.category),
      diffSnippets,
    );
    results.push(result);
  }

  return results;
}

/**
 * Generate updated content for a single article
 */
async function generateArticleContent(
  config: AutoDocsConfig,
  article: AffectedArticle,
  categoryScreenshots: ScreenshotResult[],
  diffSnippets: Record<string, string>,
): Promise<GeneratedDocContent> {
  const docsContentDir = config.docs.contentDir;
  const fileExtension = config.docs.format;

  // Validate category and slug to prevent path traversal
  if (!isValidPathComponent(article.category)) {
    console.error(
      `Invalid category "${article.category}" - potential path traversal attempt`,
    );
    return {
      slug: article.slug,
      category: article.category,
      content: "",
      screenshotPaths: [],
      success: false,
      error: `Invalid category: ${article.category}`,
    };
  }

  if (!isValidPathComponent(article.slug)) {
    console.error(
      `Invalid slug "${article.slug}" - potential path traversal attempt`,
    );
    return {
      slug: article.slug,
      category: article.category,
      content: "",
      screenshotPaths: [],
      success: false,
      error: `Invalid slug: ${article.slug}`,
    };
  }

  const articlePath = path.join(
    docsContentDir,
    article.category,
    `${article.slug}.${fileExtension}`,
  );

  // Double-check that resolved path is within the docs directory
  if (!isPathWithinDirectory(articlePath, docsContentDir)) {
    console.error(
      `Path traversal detected: ${articlePath} is outside ${docsContentDir}`,
    );
    return {
      slug: article.slug,
      category: article.category,
      content: "",
      screenshotPaths: [],
      success: false,
      error: "Path traversal attempt detected",
    };
  }

  console.log(`Generating content for ${article.category}/${article.slug}...`);

  try {
    // Read existing article content
    if (!fs.existsSync(articlePath)) {
      throw new Error(`Article file not found: ${articlePath}`);
    }

    const fileContent = fs.readFileSync(articlePath, "utf-8");
    const { data: frontmatter, content: existingContent } = matter(fileContent);

    // Get available screenshot paths for this category
    const availableScreenshots = categoryScreenshots
      .filter((s) => s.success)
      .map((s) => ({
        name: s.config.name,
        path: getScreenshotPublicPath(config, s.config),
      }));

    // Generate updated content using Claude
    const updatedContent = await generateWithClaude(
      config,
      article,
      existingContent,
      frontmatter,
      availableScreenshots,
      diffSnippets,
    );

    // Reconstruct the full file
    const fullContent = matter.stringify(updatedContent, frontmatter);

    return {
      slug: article.slug,
      category: article.category,
      content: fullContent,
      screenshotPaths: availableScreenshots.map((s) => s.path),
      success: true,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(
      `  Failed to generate ${article.category}/${article.slug}: ${errorMessage}`,
    );

    return {
      slug: article.slug,
      category: article.category,
      content: "",
      screenshotPaths: [],
      success: false,
      error: errorMessage,
    };
  }
}

/**
 * Use Claude API to generate updated article content
 */
async function generateWithClaude(
  config: AutoDocsConfig,
  article: AffectedArticle,
  existingContent: string,
  frontmatter: Record<string, unknown>,
  screenshots: { name: string; path: string }[],
  diffSnippets: Record<string, string>,
): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY environment variable is not set");
  }

  const client = new Anthropic({ apiKey });

  // Build context about the relevant changes
  const relevantDiff = article.relevantChanges
    .map((change) => diffSnippets[change] || change)
    .join("\n\n");

  // Build template context
  const context = buildTemplateContext(config, {
    article,
    existingContent,
    frontmatter,
    screenshots,
    relevantDiff,
    docFormat: config.docs.format,
  });

  // Load and render the generation prompt
  const prompt = renderBuiltInTemplate("generate-content.md", context);

  const response = await callClaudeWithRetry(client, prompt, config);

  // Clean up response (remove any accidental code fences)
  let cleaned = response.trim();
  if (cleaned.startsWith("```mdx") || cleaned.startsWith("```md")) {
    cleaned = cleaned.replace(/^```(?:mdx|md)\n?/, "");
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.slice(3);
  }
  if (cleaned.endsWith("```")) {
    cleaned = cleaned.slice(0, -3);
  }

  return cleaned.trim();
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
  const maxTokens = getGenerationMaxTokens(docsConfig);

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
 * Sleep helper
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Write generated content to files
 */
export async function writeGeneratedDocs(
  config: AutoDocsConfig,
  docs: GeneratedDocContent[],
): Promise<{ written: string[]; errors: string[] }> {
  const docsContentDir = config.docs.contentDir;
  const fileExtension = config.docs.format;
  const written: string[] = [];
  const errors: string[] = [];

  for (const doc of docs) {
    if (!doc.success) {
      errors.push(`${doc.category}/${doc.slug}: ${doc.error}`);
      continue;
    }

    const filePath = path.join(
      docsContentDir,
      doc.category,
      `${doc.slug}.${fileExtension}`,
    );

    try {
      // Ensure directory exists
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(filePath, doc.content, "utf-8");
      written.push(filePath);
      console.log(`  Wrote: ${filePath}`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      errors.push(`${doc.category}/${doc.slug}: ${errorMessage}`);
    }
  }

  return { written, errors };
}

/**
 * Create a summary of documentation changes for PR description
 */
export function createPrSummary(
  docs: GeneratedDocContent[],
  screenshots: ScreenshotResult[],
  suggestedNewArticles: SuggestedNewArticle[] = [],
): string {
  const successfulDocs = docs.filter((d) => d.success);
  const failedDocs = docs.filter((d) => !d.success);
  const successfulScreenshots = screenshots.filter((s) => s.success);
  const failedScreenshots = screenshots.filter((s) => !s.success);

  let summary = "## Documentation Updates\n\n";

  if (successfulDocs.length > 0) {
    summary += "### Updated Articles\n\n";
    for (const doc of successfulDocs) {
      summary += `- \`${doc.category}/${doc.slug}\`\n`;
    }
    summary += "\n";
  }

  if (successfulScreenshots.length > 0) {
    summary += "### Captured Screenshots\n\n";
    for (const screenshot of successfulScreenshots) {
      summary += `- \`${screenshot.config.category}/${screenshot.config.name}.png\`\n`;
    }
    summary += "\n";
  }

  if (suggestedNewArticles.length > 0) {
    summary += "### Suggested New Articles (Requires Manual Approval)\n\n";
    summary +=
      "> The following new articles were suggested by AI analysis. These are NOT automatically created.\n";
    summary +=
      "> Review each suggestion and create manually if appropriate.\n\n";

    for (const suggestion of suggestedNewArticles) {
      summary += `#### ${suggestion.suggestedTitle}\n\n`;
      summary += `- **Category**: \`${suggestion.category}\`\n`;
      summary += `- **Suggested slug**: \`${suggestion.suggestedSlug}\`\n`;
      summary += `- **Rationale**: ${suggestion.rationale}\n`;
      if (suggestion.suggestedTopics.length > 0) {
        summary += `- **Suggested topics**:\n`;
        for (const topic of suggestion.suggestedTopics) {
          summary += `  - ${topic}\n`;
        }
      }
      summary += "\n";
    }
  }

  if (failedDocs.length > 0 || failedScreenshots.length > 0) {
    summary += "### Errors\n\n";
    for (const doc of failedDocs) {
      summary += `- Article \`${doc.category}/${doc.slug}\`: ${doc.error}\n`;
    }
    for (const screenshot of failedScreenshots) {
      summary += `- Screenshot \`${screenshot.config.name}\`: ${screenshot.error}\n`;
    }
    summary += "\n";
  }

  summary += "### Review Checklist\n\n";
  summary += "- [ ] Verify updated content is accurate\n";
  summary += "- [ ] Check screenshots display correctly\n";
  summary += "- [ ] Review for broken links\n";
  summary += "- [ ] Test any referenced features\n";
  if (suggestedNewArticles.length > 0) {
    summary +=
      "- [ ] Review suggested new articles and create if appropriate\n";
  }

  summary += "\n---\n";
  summary +=
    "*Generated with [auto-docs](https://github.com/craighewitt/auto-docs)*\n";

  return summary;
}
