/**
 * GitHub Action entry point for auto-docs
 */

import * as core from "@actions/core";
import * as github from "@actions/github";
import * as exec from "@actions/exec";
import { updateDocs } from "../src/index.js";

async function run(): Promise<void> {
  try {
    // Get inputs
    const anthropicApiKey = core.getInput("anthropic-api-key", {
      required: true,
    });
    const configPath = core.getInput("config-path") || "./docs-config.json";
    const stagingUrl = core.getInput("staging-url");
    const authMethod = core.getInput("auth-method") || "none";
    const authEmail = core.getInput("auth-email");
    const authPassword = core.getInput("auth-password");
    const authApiKey = core.getInput("auth-api-key");
    const authCookies = core.getInput("auth-cookies");
    const vercelBypassSecret = core.getInput("vercel-bypass-secret");
    const dryRun = core.getInput("dry-run") === "true";
    const skipScreenshots = core.getInput("skip-screenshots") === "true";
    const createPr = core.getInput("create-pr") !== "false";
    const prBranch = core.getInput("pr-branch");
    const prTitle = core.getInput("pr-title");
    const githubToken = core.getInput("github-token");

    // Set environment variables for the auto-docs library
    process.env.ANTHROPIC_API_KEY = anthropicApiKey;
    if (stagingUrl) process.env.STAGING_URL = stagingUrl;
    if (authMethod) process.env.AUTH_METHOD = authMethod;
    if (authEmail) process.env.AUTH_EMAIL = authEmail;
    if (authPassword) process.env.AUTH_PASSWORD = authPassword;
    if (authApiKey) process.env.AUTH_API_KEY = authApiKey;
    if (authCookies) process.env.AUTH_COOKIES = authCookies;
    if (vercelBypassSecret)
      process.env.VERCEL_BYPASS_SECRET = vercelBypassSecret;

    core.info("Starting auto-docs...");

    // Run the documentation update
    const result = await updateDocs({
      configPath,
      dryRun,
      skipScreenshots,
    });

    // Set outputs
    core.setOutput("docs-updated", result.docsUpdated.toString());
    core.setOutput(
      "updated-articles",
      JSON.stringify(
        result.updatedArticles
          .filter((a) => a.success)
          .map((a) => `${a.category}/${a.slug}`),
      ),
    );
    core.setOutput(
      "captured-screenshots",
      JSON.stringify(
        result.capturedScreenshots.filter((s) => s.success).map((s) => s.path),
      ),
    );

    // Log the PR summary
    core.info("\n" + result.prSummary);

    // Log any errors
    if (result.errors.length > 0) {
      core.warning(`Encountered ${result.errors.length} errors:`);
      for (const error of result.errors) {
        core.warning(`  - ${error}`);
      }
    }

    // Create PR if requested and there are changes
    if (createPr && result.docsUpdated && !dryRun && githubToken) {
      await createPullRequest(result, prBranch, prTitle, githubToken);
    }

    // Fail if we expected updates but none were made
    if (result.analysis.needsUpdate && !result.docsUpdated) {
      core.setFailed("Failed to update any documentation");
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    core.setFailed(`auto-docs failed: ${message}`);
  }
}

async function createPullRequest(
  result: Awaited<ReturnType<typeof updateDocs>>,
  customBranch: string | undefined,
  customTitle: string | undefined,
  githubToken: string,
): Promise<void> {
  const octokit = github.getOctokit(githubToken);
  const { owner, repo } = github.context.repo;

  // Generate branch name
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const branchName = customBranch || `auto-docs/update-${timestamp}`;

  core.info(`Creating branch: ${branchName}`);

  // Get current branch/ref
  const currentRef = github.context.ref.replace("refs/heads/", "");

  // Get the current commit SHA
  const { data: refData } = await octokit.rest.git.getRef({
    owner,
    repo,
    ref: `heads/${currentRef}`,
  });
  const sha = refData.object.sha;

  // Create the new branch
  await octokit.rest.git.createRef({
    owner,
    repo,
    ref: `refs/heads/${branchName}`,
    sha,
  });

  // Stage and commit changes
  await exec.exec("git", ["config", "user.name", "auto-docs[bot]"]);
  await exec.exec("git", [
    "config",
    "user.email",
    "auto-docs[bot]@users.noreply.github.com",
  ]);
  await exec.exec("git", ["checkout", branchName]);
  await exec.exec("git", ["add", "."]);
  await exec.exec("git", [
    "commit",
    "-m",
    "docs: Update documentation via auto-docs",
  ]);
  await exec.exec("git", ["push", "origin", branchName]);

  // Create the pull request
  const prTitleText = customTitle || `docs: Update documentation (auto-docs)`;

  const { data: pr } = await octokit.rest.pulls.create({
    owner,
    repo,
    title: prTitleText,
    head: branchName,
    base: currentRef,
    body: result.prSummary,
  });

  core.info(`Created PR #${pr.number}: ${pr.html_url}`);
  core.setOutput("pr-number", pr.number.toString());
  core.setOutput("pr-url", pr.html_url);
}

run();
