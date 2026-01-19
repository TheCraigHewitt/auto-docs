import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import {
  loadConfig,
  findAffectedCategories,
  getScreenshotsForCategories,
  getArticlesForCategories,
  getScreenshotOutputPath,
  resolveConfigPaths,
} from "../config-loader.js";
import type { AutoDocsConfig } from "../types.js";

describe("config-loader", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "auto-docs-test-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const validConfig: AutoDocsConfig = {
    app: {
      name: "TestApp",
      description: "A test application",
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
        codePaths: ["src/onboarding/**", "lib/setup/**"],
        articles: ["quickstart", "installation"],
        screenshots: [
          {
            path: "/dashboard",
            name: "dashboard-overview",
            waitForSelector: "[data-testid='main']",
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

  describe("loadConfig", () => {
    it("should load a valid config file", () => {
      const configPath = path.join(tempDir, "docs-config.json");
      fs.writeFileSync(configPath, JSON.stringify(validConfig));

      const config = loadConfig(configPath);

      expect(config.app.name).toBe("TestApp");
      expect(config.categories).toHaveLength(2);
    });

    it("should throw error for missing config file", () => {
      const configPath = path.join(tempDir, "nonexistent.json");

      expect(() => loadConfig(configPath)).toThrow(
        "Configuration file not found",
      );
    });

    it("should throw error for invalid JSON", () => {
      const configPath = path.join(tempDir, "invalid.json");
      fs.writeFileSync(configPath, "{ invalid json }");

      expect(() => loadConfig(configPath)).toThrow(
        "Failed to parse configuration file",
      );
    });

    it("should throw error for missing app section", () => {
      const configPath = path.join(tempDir, "docs-config.json");
      const invalidConfig = { ...validConfig, app: undefined };
      fs.writeFileSync(configPath, JSON.stringify(invalidConfig));

      expect(() => loadConfig(configPath)).toThrow(
        "must have an 'app' section",
      );
    });

    it("should throw error for missing app.name", () => {
      const configPath = path.join(tempDir, "docs-config.json");
      const invalidConfig = {
        ...validConfig,
        app: { description: "test" },
      };
      fs.writeFileSync(configPath, JSON.stringify(invalidConfig));

      expect(() => loadConfig(configPath)).toThrow("app.name is required");
    });

    it("should throw error for invalid docs.format", () => {
      const configPath = path.join(tempDir, "docs-config.json");
      const invalidConfig = {
        ...validConfig,
        docs: { ...validConfig.docs, format: "invalid" },
      };
      fs.writeFileSync(configPath, JSON.stringify(invalidConfig));

      expect(() => loadConfig(configPath)).toThrow(
        "docs.format must be 'mdx' or 'md'",
      );
    });

    it("should throw error for empty categories array", () => {
      const configPath = path.join(tempDir, "docs-config.json");
      const invalidConfig = { ...validConfig, categories: [] };
      fs.writeFileSync(configPath, JSON.stringify(invalidConfig));

      expect(() => loadConfig(configPath)).toThrow(
        "At least one category must be defined",
      );
    });

    it("should validate screenshot config", () => {
      const configPath = path.join(tempDir, "docs-config.json");
      const invalidConfig = {
        ...validConfig,
        categories: [
          {
            name: "test",
            codePaths: [],
            articles: [],
            screenshots: [{ name: "test" }], // missing path
          },
        ],
      };
      fs.writeFileSync(configPath, JSON.stringify(invalidConfig));

      expect(() => loadConfig(configPath)).toThrow("must have a path");
    });
  });

  describe("findAffectedCategories", () => {
    it("should find categories matching changed files", () => {
      const changedFiles = [
        "src/onboarding/welcome.tsx",
        "src/features/dashboard.tsx",
      ];

      const affected = findAffectedCategories(validConfig, changedFiles);

      expect(affected).toContain("getting-started");
      expect(affected).toContain("features");
    });

    it("should return empty array for unrelated files", () => {
      const changedFiles = ["README.md", "package.json"];

      const affected = findAffectedCategories(validConfig, changedFiles);

      expect(affected).toHaveLength(0);
    });

    it("should handle glob patterns with **", () => {
      const changedFiles = ["lib/setup/config/default.ts"];

      const affected = findAffectedCategories(validConfig, changedFiles);

      expect(affected).toContain("getting-started");
    });

    it("should not duplicate categories", () => {
      const changedFiles = [
        "src/onboarding/step1.tsx",
        "src/onboarding/step2.tsx",
        "lib/setup/init.ts",
      ];

      const affected = findAffectedCategories(validConfig, changedFiles);

      expect(affected.filter((c) => c === "getting-started")).toHaveLength(1);
    });
  });

  describe("getScreenshotsForCategories", () => {
    it("should return screenshots for specified categories", () => {
      const screenshots = getScreenshotsForCategories(validConfig, [
        "getting-started",
      ]);

      expect(screenshots).toHaveLength(1);
      expect(screenshots[0].name).toBe("dashboard-overview");
      expect(screenshots[0].category).toBe("getting-started");
    });

    it("should return empty array for categories without screenshots", () => {
      const screenshots = getScreenshotsForCategories(validConfig, [
        "features",
      ]);

      expect(screenshots).toHaveLength(0);
    });

    it("should return screenshots from multiple categories", () => {
      const configWithMoreScreenshots: AutoDocsConfig = {
        ...validConfig,
        categories: [
          ...validConfig.categories,
          {
            name: "advanced",
            codePaths: ["src/advanced/**"],
            articles: ["advanced-topic"],
            screenshots: [{ path: "/advanced", name: "advanced-view" }],
          },
        ],
      };

      const screenshots = getScreenshotsForCategories(
        configWithMoreScreenshots,
        ["getting-started", "advanced"],
      );

      expect(screenshots).toHaveLength(2);
    });
  });

  describe("getArticlesForCategories", () => {
    it("should return articles for specified categories", () => {
      const articles = getArticlesForCategories(validConfig, [
        "getting-started",
      ]);

      expect(articles).toHaveLength(2);
      expect(articles).toContainEqual({
        category: "getting-started",
        slug: "quickstart",
      });
      expect(articles).toContainEqual({
        category: "getting-started",
        slug: "installation",
      });
    });

    it("should return articles from multiple categories", () => {
      const articles = getArticlesForCategories(validConfig, [
        "getting-started",
        "features",
      ]);

      expect(articles).toHaveLength(4);
    });

    it("should return empty array for unknown category", () => {
      const articles = getArticlesForCategories(validConfig, ["unknown"]);

      expect(articles).toHaveLength(0);
    });
  });

  describe("getScreenshotOutputPath", () => {
    it("should generate correct output path", () => {
      const screenshotConfig = {
        path: "/dashboard",
        name: "dashboard-view",
        category: "getting-started",
      };

      const outputPath = getScreenshotOutputPath(validConfig, screenshotConfig);

      // path.join normalizes the path, removing ./ prefix
      expect(outputPath).toBe(
        "public/screenshots/getting-started/dashboard-view.png",
      );
    });
  });

  describe("resolveConfigPaths", () => {
    it("should resolve relative paths to absolute", () => {
      const resolved = resolveConfigPaths(validConfig, "/project/root");

      expect(resolved.docs.contentDir).toBe("/project/root/docs");
      expect(resolved.docs.screenshotDir).toBe(
        "/project/root/public/screenshots",
      );
    });

    it("should not modify other config properties", () => {
      const resolved = resolveConfigPaths(validConfig, "/project/root");

      expect(resolved.app.name).toBe("TestApp");
      expect(resolved.categories).toHaveLength(2);
    });
  });
});
