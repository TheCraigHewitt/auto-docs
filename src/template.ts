/**
 * Simple template engine for prompt templates
 * Uses Handlebars-style syntax for variable interpolation
 */

import * as fs from "fs";
import * as path from "path";
import Handlebars from "handlebars";
import type { AutoDocsConfig } from "./types.js";

// Register custom helpers
Handlebars.registerHelper("json", function (context) {
  return JSON.stringify(context, null, 2);
});

Handlebars.registerHelper("join", function (array, separator) {
  if (!Array.isArray(array)) return "";
  return array.join(separator || ", ");
});

Handlebars.registerHelper("truncate", function (text, length) {
  if (typeof text !== "string") return "";
  if (text.length <= length) return text;
  return text.slice(0, length) + "...";
});

/** Cache for compiled templates */
const templateCache = new Map<string, HandlebarsTemplateDelegate>();

/**
 * Load and compile a template from a file
 */
export function loadTemplate(templatePath: string): HandlebarsTemplateDelegate {
  // Check cache
  if (templateCache.has(templatePath)) {
    return templateCache.get(templatePath)!;
  }

  // Check if file exists
  if (!fs.existsSync(templatePath)) {
    throw new Error(`Template file not found: ${templatePath}`);
  }

  // Read and compile template
  const templateContent = fs.readFileSync(templatePath, "utf-8");
  const compiled = Handlebars.compile(templateContent);

  // Cache for future use
  templateCache.set(templatePath, compiled);

  return compiled;
}

/**
 * Load a built-in prompt template from the prompts directory
 */
export function loadBuiltInTemplate(
  templateName: string,
): HandlebarsTemplateDelegate {
  // Look in multiple locations:
  // 1. User's project prompts directory (allows overrides)
  // 2. auto-docs package prompts directory (default templates)

  const userPromptPath = path.join(process.cwd(), "prompts", templateName);
  const packagePromptPath = path.join(__dirname, "..", "prompts", templateName);

  // Try user prompts first (allows customization)
  if (fs.existsSync(userPromptPath)) {
    return loadTemplate(userPromptPath);
  }

  // Fall back to package prompts
  if (fs.existsSync(packagePromptPath)) {
    return loadTemplate(packagePromptPath);
  }

  throw new Error(
    `Template "${templateName}" not found. Searched:\n` +
      `  - ${userPromptPath}\n` +
      `  - ${packagePromptPath}`,
  );
}

/**
 * Render a template with the given context
 */
export function renderTemplate(
  template: HandlebarsTemplateDelegate,
  context: Record<string, unknown>,
): string {
  return template(context);
}

/**
 * Load and render a built-in template in one call
 */
export function renderBuiltInTemplate(
  templateName: string,
  context: Record<string, unknown>,
): string {
  const template = loadBuiltInTemplate(templateName);
  return renderTemplate(template, context);
}

/**
 * Build the standard context object from config
 * This is the context available to all prompt templates
 */
export function buildTemplateContext(
  config: AutoDocsConfig,
  additionalContext: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    app: config.app,
    docs: config.docs,
    git: config.git,
    categories: config.categories,
    // Flatten categories for easier iteration
    allCategories: config.categories.map((c) => c.name),
    allArticles: config.categories.flatMap((c) =>
      c.articles.map((a) => ({ category: c.name, slug: a })),
    ),
    // Add any additional context
    ...additionalContext,
  };
}

/**
 * Clear the template cache (useful for testing or hot reloading)
 */
export function clearTemplateCache(): void {
  templateCache.clear();
}
