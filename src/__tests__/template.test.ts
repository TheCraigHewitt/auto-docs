import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import {
  loadTemplate,
  renderTemplate,
  buildTemplateContext,
  clearTemplateCache,
} from "../template.js";
import type { AutoDocsConfig } from "../types.js";

describe("template", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "auto-docs-template-test-"),
    );
    clearTemplateCache();
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
    clearTemplateCache();
  });

  const testConfig: AutoDocsConfig = {
    app: {
      name: "TestApp",
      description: "A test application for testing",
    },
    docs: {
      contentDir: "./docs",
      screenshotDir: "./public/screenshots",
      format: "mdx",
    },
    git: {
      baseBranch: "main",
      prTargetBranch: "main",
    },
    categories: [
      {
        name: "getting-started",
        codePaths: ["src/onboarding/**"],
        articles: ["quickstart", "installation"],
        screenshots: [
          {
            path: "/dashboard",
            name: "dashboard-view",
          },
        ],
      },
      {
        name: "features",
        codePaths: ["src/features/**"],
        articles: ["feature-one", "feature-two"],
        screenshots: [],
      },
    ],
  };

  describe("loadTemplate", () => {
    it("should load and compile a template file", () => {
      const templatePath = path.join(tempDir, "test.md");
      fs.writeFileSync(templatePath, "Hello {{name}}!");

      const template = loadTemplate(templatePath);

      expect(typeof template).toBe("function");
    });

    it("should throw error for missing template file", () => {
      const templatePath = path.join(tempDir, "nonexistent.md");

      expect(() => loadTemplate(templatePath)).toThrow(
        "Template file not found",
      );
    });

    it("should cache templates for repeated loads", () => {
      const templatePath = path.join(tempDir, "cached.md");
      fs.writeFileSync(templatePath, "Original content");

      const template1 = loadTemplate(templatePath);

      // Modify file after first load
      fs.writeFileSync(templatePath, "Modified content");

      const template2 = loadTemplate(templatePath);

      // Should return cached version (same reference)
      expect(template1).toBe(template2);
    });

    it("should return fresh template after cache clear", () => {
      const templatePath = path.join(tempDir, "refresh.md");
      fs.writeFileSync(templatePath, "Content v1: {{version}}");

      const template1 = loadTemplate(templatePath);
      const result1 = template1({ version: "1.0" });

      clearTemplateCache();

      fs.writeFileSync(templatePath, "Content v2: {{version}}");
      const template2 = loadTemplate(templatePath);
      const result2 = template2({ version: "2.0" });

      expect(result1).toBe("Content v1: 1.0");
      expect(result2).toBe("Content v2: 2.0");
    });
  });

  describe("renderTemplate", () => {
    it("should render simple variable substitution", () => {
      const templatePath = path.join(tempDir, "simple.md");
      fs.writeFileSync(templatePath, "Hello {{name}}, welcome to {{app}}!");

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, { name: "User", app: "TestApp" });

      expect(result).toBe("Hello User, welcome to TestApp!");
    });

    it("should render nested object properties", () => {
      const templatePath = path.join(tempDir, "nested.md");
      fs.writeFileSync(templatePath, "App: {{app.name}} - {{app.description}}");

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        app: { name: "MyApp", description: "A great app" },
      });

      expect(result).toBe("App: MyApp - A great app");
    });

    it("should render each loops", () => {
      const templatePath = path.join(tempDir, "loop.md");
      fs.writeFileSync(
        templatePath,
        "Categories:\n{{#each categories}}- {{this.name}}\n{{/each}}",
      );

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        categories: [{ name: "getting-started" }, { name: "features" }],
      });

      expect(result).toContain("- getting-started");
      expect(result).toContain("- features");
    });

    it("should render conditionals", () => {
      const templatePath = path.join(tempDir, "conditional.md");
      fs.writeFileSync(
        templatePath,
        "{{#if showDetails}}Details: {{details}}{{else}}No details{{/if}}",
      );

      const template = loadTemplate(templatePath);

      const withDetails = renderTemplate(template, {
        showDetails: true,
        details: "Some info",
      });
      expect(withDetails).toBe("Details: Some info");

      const withoutDetails = renderTemplate(template, {
        showDetails: false,
        details: "Some info",
      });
      expect(withoutDetails).toBe("No details");
    });
  });

  describe("custom helpers", () => {
    it("should render json helper", () => {
      const templatePath = path.join(tempDir, "json.md");
      fs.writeFileSync(templatePath, "Config: {{{json config}}}");

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        config: { key: "value", num: 42 },
      });

      expect(result).toContain('"key": "value"');
      expect(result).toContain('"num": 42');
    });

    it("should render join helper", () => {
      const templatePath = path.join(tempDir, "join.md");
      fs.writeFileSync(templatePath, 'Items: {{join items ", "}}');

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        items: ["apple", "banana", "cherry"],
      });

      expect(result).toBe("Items: apple, banana, cherry");
    });

    it("should handle join with non-array gracefully", () => {
      const templatePath = path.join(tempDir, "join-invalid.md");
      fs.writeFileSync(templatePath, 'Items: {{join items ", "}}');

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        items: "not-an-array",
      });

      expect(result).toBe("Items: ");
    });

    it("should render truncate helper", () => {
      const templatePath = path.join(tempDir, "truncate.md");
      fs.writeFileSync(templatePath, "Text: {{truncate longText 10}}");

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        longText: "This is a very long text that should be truncated",
      });

      expect(result).toBe("Text: This is a ...");
    });

    it("should not truncate short text", () => {
      const templatePath = path.join(tempDir, "truncate-short.md");
      fs.writeFileSync(templatePath, "Text: {{truncate shortText 100}}");

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        shortText: "Short",
      });

      expect(result).toBe("Text: Short");
    });

    it("should handle truncate with non-string gracefully", () => {
      const templatePath = path.join(tempDir, "truncate-invalid.md");
      fs.writeFileSync(templatePath, "Text: {{truncate notString 10}}");

      const template = loadTemplate(templatePath);
      const result = renderTemplate(template, {
        notString: 12345,
      });

      expect(result).toBe("Text: ");
    });
  });

  describe("buildTemplateContext", () => {
    it("should build context from config", () => {
      const context = buildTemplateContext(testConfig);

      expect(context.app).toEqual(testConfig.app);
      expect(context.docs).toEqual(testConfig.docs);
      expect(context.git).toEqual(testConfig.git);
      expect(context.categories).toEqual(testConfig.categories);
    });

    it("should include flattened allCategories", () => {
      const context = buildTemplateContext(testConfig);

      expect(context.allCategories).toEqual(["getting-started", "features"]);
    });

    it("should include flattened allArticles", () => {
      const context = buildTemplateContext(testConfig);

      expect(context.allArticles).toEqual([
        { category: "getting-started", slug: "quickstart" },
        { category: "getting-started", slug: "installation" },
        { category: "features", slug: "feature-one" },
        { category: "features", slug: "feature-two" },
      ]);
    });

    it("should merge additional context", () => {
      const context = buildTemplateContext(testConfig, {
        customVar: "custom value",
        anotherVar: 42,
      });

      expect(context.customVar).toBe("custom value");
      expect(context.anotherVar).toBe(42);
      expect(context.app).toEqual(testConfig.app);
    });

    it("should allow additional context to override default values", () => {
      const context = buildTemplateContext(testConfig, {
        app: { name: "OverriddenApp", description: "Overridden" },
      });

      expect(context.app).toEqual({
        name: "OverriddenApp",
        description: "Overridden",
      });
    });
  });

  describe("clearTemplateCache", () => {
    it("should clear all cached templates", () => {
      const templatePath1 = path.join(tempDir, "cache1.md");
      const templatePath2 = path.join(tempDir, "cache2.md");
      fs.writeFileSync(templatePath1, "Template 1");
      fs.writeFileSync(templatePath2, "Template 2");

      // Load templates to cache them
      const t1 = loadTemplate(templatePath1);
      const t2 = loadTemplate(templatePath2);

      // Modify files
      fs.writeFileSync(templatePath1, "Modified 1");
      fs.writeFileSync(templatePath2, "Modified 2");

      // Before clear, should still return cached
      expect(loadTemplate(templatePath1)).toBe(t1);
      expect(loadTemplate(templatePath2)).toBe(t2);

      // Clear cache
      clearTemplateCache();

      // After clear, should load fresh
      const newT1 = loadTemplate(templatePath1);
      const newT2 = loadTemplate(templatePath2);
      expect(newT1).not.toBe(t1);
      expect(newT2).not.toBe(t2);
    });
  });

  describe("integration with config", () => {
    it("should render a complete prompt template", () => {
      const templatePath = path.join(tempDir, "prompt.md");
      fs.writeFileSync(
        templatePath,
        `# {{app.name}} Documentation

{{app.description}}

## Categories
{{#each categories}}
### {{name}}
Articles: {{join articles ", "}}
{{/each}}

## All Articles
{{#each allArticles}}
- {{category}}/{{slug}}
{{/each}}`,
      );

      const template = loadTemplate(templatePath);
      const context = buildTemplateContext(testConfig);
      const result = renderTemplate(template, context);

      expect(result).toContain("# TestApp Documentation");
      expect(result).toContain("A test application for testing");
      expect(result).toContain("### getting-started");
      expect(result).toContain("Articles: quickstart, installation");
      expect(result).toContain("- getting-started/quickstart");
      expect(result).toContain("- features/feature-one");
    });
  });
});
