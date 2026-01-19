#!/usr/bin/env node
/**
 * auto-docs CLI
 *
 * Usage:
 *   npx auto-docs [options]
 *   npx tsx src/cli.ts [options]
 *
 * Options:
 *   --config, -c <path>    Path to docs-config.json (default: ./docs-config.json)
 *   --dry-run              Skip writing files, just show what would change
 *   --skip-screenshots     Skip screenshot capture
 *   --help, -h             Show this help message
 *
 * Environment variables:
 *   ANTHROPIC_API_KEY      Required. Claude API key for analysis and generation
 *   STAGING_URL            Base URL for staging site (for screenshots)
 *   AUTH_METHOD            Authentication method: email-password, api-key, cookie, none
 *   AUTH_EMAIL             Email for email-password auth
 *   AUTH_PASSWORD          Password for email-password auth
 *   AUTH_API_KEY           API key for api-key auth
 *   AUTH_COOKIES           JSON array of cookies for cookie auth
 *   GIT_DIFF_BASE          Base ref for git diff (overrides config)
 *   DRY_RUN                Set to "true" to skip writing files
 */

import { config } from "dotenv";
import { updateDocs } from "./index.js";

// Load environment variables from .env files
config({ path: ".env.local" });
config({ path: ".env" });

interface CliArgs {
  configPath?: string;
  dryRun: boolean;
  skipScreenshots: boolean;
  help: boolean;
}

function parseArgs(args: string[]): CliArgs {
  const result: CliArgs = {
    dryRun: false,
    skipScreenshots: false,
    help: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    switch (arg) {
      case "--config":
      case "-c":
        result.configPath = args[++i];
        break;
      case "--dry-run":
        result.dryRun = true;
        break;
      case "--skip-screenshots":
        result.skipScreenshots = true;
        break;
      case "--help":
      case "-h":
        result.help = true;
        break;
      default:
        if (arg.startsWith("-")) {
          console.error(`Unknown option: ${arg}`);
          result.help = true;
        }
    }
  }

  return result;
}

function showHelp(): void {
  console.log(`
auto-docs - Self-Updating Documentation System

Usage:
  npx auto-docs [options]

Options:
  --config, -c <path>    Path to docs-config.json (default: ./docs-config.json)
  --dry-run              Skip writing files, just show what would change
  --skip-screenshots     Skip screenshot capture
  --help, -h             Show this help message

Environment Variables:
  ANTHROPIC_API_KEY      Required. Claude API key for analysis and generation
  STAGING_URL            Base URL for staging site (for screenshots)
  AUTH_METHOD            Authentication method: email-password, api-key, cookie, none
  AUTH_EMAIL             Email for email-password auth
  AUTH_PASSWORD          Password for email-password auth
  AUTH_API_KEY           API key for api-key auth
  AUTH_COOKIES           JSON array of cookies for cookie auth
  GIT_DIFF_BASE          Base ref for git diff (overrides config)
  DRY_RUN                Set to "true" to skip writing files

Example:
  # Basic usage
  npx auto-docs

  # Dry run with custom config
  npx auto-docs --config ./config/docs.json --dry-run

  # Skip screenshots
  npx auto-docs --skip-screenshots

For more information, visit: https://github.com/craighewitt/auto-docs
`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    showHelp();
    process.exit(0);
  }

  // Check for required environment variables
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("ERROR: ANTHROPIC_API_KEY environment variable is required");
    console.error("Set it in your environment or in a .env.local file");
    process.exit(1);
  }

  try {
    const result = await updateDocs({
      configPath: args.configPath,
      dryRun: args.dryRun,
      skipScreenshots: args.skipScreenshots,
    });

    // Output result summary
    console.log("\n" + result.prSummary);

    if (result.errors.length > 0) {
      console.error("\nErrors encountered:");
      for (const error of result.errors) {
        console.error(`  - ${error}`);
      }
    }

    // Exit with error code if no docs updated but we expected updates
    if (result.analysis.needsUpdate && !result.docsUpdated) {
      console.error("\nFailed to update any documentation");
      process.exit(1);
    }

    process.exit(0);
  } catch (error) {
    console.error("Fatal error:", error);
    process.exit(1);
  }
}

// Run if executed directly
main();
