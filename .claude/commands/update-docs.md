# Update Documentation

Analyze code changes and update documentation automatically using the auto-docs system.

## Prerequisites

Before running this command, ensure:

1. You have a `docs-config.json` file in your project root
2. The `ANTHROPIC_API_KEY` environment variable is set
3. For screenshots: `STAGING_URL` and auth credentials are configured

## Usage

This command will:

1. Analyze git diff between your base branch and current branch
2. Identify which documentation articles are affected
3. Optionally capture screenshots from your staging environment
4. Generate updated documentation content using Claude
5. Create the updated files (or show what would change in dry-run mode)

## Instructions

Run the documentation update process:

```bash
# First, ensure you have the auto-docs package
npx auto-docs

# Or if installed locally
npm run auto-docs

# Dry run (show what would change without writing files)
npx auto-docs --dry-run

# Skip screenshots
npx auto-docs --skip-screenshots

# Custom config path
npx auto-docs --config ./config/my-docs-config.json
```

## Configuration

Create a `docs-config.json` file:

```json
{
  "app": {
    "name": "MyApp",
    "description": "A description of your application"
  },
  "docs": {
    "contentDir": "./docs",
    "screenshotDir": "./public/screenshots",
    "format": "mdx"
  },
  "git": {
    "baseBranch": "main",
    "prTargetBranch": "main"
  },
  "categories": [
    {
      "name": "getting-started",
      "codePaths": ["src/onboarding/**", "lib/setup/**"],
      "articles": ["quickstart", "installation"],
      "screenshots": [
        {
          "path": "/dashboard",
          "name": "dashboard-overview",
          "waitForSelector": "[data-testid='main']"
        }
      ]
    }
  ]
}
```

## Environment Variables

Required:

- `ANTHROPIC_API_KEY` - Claude API key

For screenshots (optional):

- `STAGING_URL` - Base URL for staging site
- `AUTH_METHOD` - Authentication method (email-password, api-key, cookie, none)
- `AUTH_EMAIL` / `AUTH_PASSWORD` - For email-password auth
- `AUTH_API_KEY` - For API key auth
- `AUTH_COOKIES` - JSON array for cookie auth
- `VERCEL_BYPASS_SECRET` - For Vercel-protected deployments

## After Running

Review the generated changes:

1. Check that updated articles are accurate
2. Verify screenshots display correctly
3. Review any suggested new articles
4. Commit the changes when satisfied

## Manual Workflow

If you prefer to run steps manually:

1. **Analyze changes**: See what docs need updating
2. **Capture screenshots**: Take new screenshots if needed
3. **Generate content**: Update the documentation
4. **Review and commit**: Check the changes and commit
