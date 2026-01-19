# auto-docs

Self-updating documentation system powered by AI. Automatically analyzes code changes, captures screenshots, and generates documentation updates.

## Features

- **AI-Powered Analysis**: Uses Claude to intelligently identify which documentation needs updating based on code changes
- **Screenshot Capture**: Automatically captures screenshots from your staging environment using Playwright
- **Flexible Authentication**: Supports email/password, API key, cookie-based, and custom auth methods
- **Multiple Formats**: Works with MDX, Markdown, and other doc formats
- **GitHub Action**: Ready-to-use action for CI/CD integration
- **Claude Code Skill**: Manual documentation updates via Claude Code CLI
- **Customizable Prompts**: Externalized templates for tailoring AI behavior

## Quick Start

### 1. Install

```bash
npm install auto-docs
# or
npx auto-docs
```

### 2. Create Configuration

Create a `docs-config.json` in your project root:

```json
{
  "app": {
    "name": "MyApp",
    "description": "A SaaS platform for widget management"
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

### 3. Set Environment Variables

```bash
# Required
export ANTHROPIC_API_KEY=your-api-key

# For screenshots (optional)
export STAGING_URL=https://staging.yourapp.com
export AUTH_METHOD=email-password
export AUTH_EMAIL=test@example.com
export AUTH_PASSWORD=test-password
```

### 4. Run

```bash
npx auto-docs
```

## GitHub Action Usage

```yaml
# .github/workflows/update-docs.yml
name: Update Documentation

on:
  push:
    branches: [develop]

jobs:
  update-docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - uses: craighewitt/auto-docs@v1
        with:
          anthropic-api-key: ${{ secrets.ANTHROPIC_API_KEY }}
          config-path: ./docs-config.json
          staging-url: ${{ vars.STAGING_URL }}
          auth-method: email-password
          auth-email: ${{ secrets.TEST_USER_EMAIL }}
          auth-password: ${{ secrets.TEST_USER_PASSWORD }}
          github-token: ${{ secrets.GITHUB_TOKEN }}
```

## Configuration Reference

### App Configuration

| Field         | Type   | Description                           |
| ------------- | ------ | ------------------------------------- |
| `name`        | string | Application name (used in AI prompts) |
| `description` | string | Brief description of your application |

### Docs Configuration

| Field           | Type              | Description                              |
| --------------- | ----------------- | ---------------------------------------- |
| `contentDir`    | string            | Directory containing documentation files |
| `screenshotDir` | string            | Directory for captured screenshots       |
| `format`        | `"mdx"` \| `"md"` | Documentation file format                |

### Git Configuration

| Field            | Type   | Description                                    |
| ---------------- | ------ | ---------------------------------------------- |
| `baseBranch`     | string | Base branch for diff comparison (e.g., "main") |
| `headBranch`     | string | Optional head branch (default: "HEAD")         |
| `prTargetBranch` | string | Target branch for PRs                          |

### AI Configuration (Optional)

| Field                 | Type   | Description                                               |
| --------------------- | ------ | --------------------------------------------------------- |
| `model`               | string | Claude model to use (default: "claude-sonnet-4-20250514") |
| `analysisMaxTokens`   | number | Max tokens for change analysis (default: 4096)            |
| `generationMaxTokens` | number | Max tokens for content generation (default: 8192)         |

Example:

```json
{
  "ai": {
    "model": "claude-sonnet-4-20250514",
    "analysisMaxTokens": 4096,
    "generationMaxTokens": 8192
  }
}
```

The model can also be set via the `ANTHROPIC_MODEL` environment variable, which takes precedence over the config file.

### Category Configuration

| Field         | Type         | Description                                   |
| ------------- | ------------ | --------------------------------------------- |
| `name`        | string       | Category identifier (e.g., "getting-started") |
| `codePaths`   | string[]     | Glob patterns for related code paths          |
| `articles`    | string[]     | Article slugs in this category                |
| `screenshots` | Screenshot[] | Screenshots to capture for this category      |

### Screenshot Configuration

| Field             | Type    | Description                                   |
| ----------------- | ------- | --------------------------------------------- |
| `path`            | string  | URL path to capture (relative to staging URL) |
| `name`            | string  | Screenshot filename (without extension)       |
| `waitForSelector` | string  | Optional selector to wait for                 |
| `delay`           | number  | Optional delay in ms after page load          |
| `width`           | number  | Optional viewport width                       |
| `height`          | number  | Optional viewport height                      |
| `fullPage`        | boolean | Whether to capture full page                  |

## Authentication Methods

### Email/Password

```bash
export AUTH_METHOD=email-password
export AUTH_EMAIL=test@example.com
export AUTH_PASSWORD=test-password
```

### API Key

```bash
export AUTH_METHOD=api-key
export AUTH_API_KEY=your-api-key
export AUTH_API_KEY_HEADER=Authorization  # optional
export AUTH_API_KEY_FORMAT="Bearer {key}"  # optional
```

### Cookie

```bash
export AUTH_METHOD=cookie
export AUTH_COOKIES='[{"name":"session","value":"abc123"}]'
```

### Custom Authentication

For custom auth flows, use the library programmatically:

```typescript
import { updateDocs, CustomAuth } from "auto-docs";

const customAuth = new CustomAuth(async (page) => {
  await page.goto("https://myapp.com/login");
  await page.fill("#email", "user@example.com");
  await page.fill("#password", "password");
  await page.click("#submit");
  await page.waitForURL("/dashboard");
});

await updateDocs({
  authProvider: customAuth,
});
```

## CLI Options

```
npx auto-docs [options]

Options:
  --config, -c <path>    Path to docs-config.json (default: ./docs-config.json)
  --dry-run              Skip writing files, just show what would change
  --skip-screenshots     Skip screenshot capture
  --help, -h             Show help message
```

## Customizing Prompts

Create a `prompts/` directory in your project to override default prompts:

```
my-project/
├── prompts/
│   ├── analyze-changes.md    # Custom analysis prompt
│   └── generate-content.md   # Custom generation prompt
└── docs-config.json
```

Templates use Handlebars syntax with these available variables:

- `{{app.name}}` - Application name
- `{{app.description}}` - Application description
- `{{categories}}` - Array of category configurations
- `{{#each categories}}...{{/each}}` - Iterate categories
- `{{join array ", "}}` - Join array with separator

## Programmatic Usage

```typescript
import { updateDocs, loadConfig, analyzeChanges } from "auto-docs";

// Full update process
const result = await updateDocs({
  configPath: "./docs-config.json",
  dryRun: true,
});

// Or use individual functions
const config = loadConfig("./docs-config.json");
const analysis = await analyzeChanges(config, gitDiff, changedFiles);
```

## How It Works

1. **Load Configuration**: Reads `docs-config.json` to understand your documentation structure
2. **Get Git Diff**: Compares base and head branches to identify code changes
3. **Pattern Matching**: First pass using glob patterns to find potentially affected categories
4. **AI Analysis**: Claude analyzes the diff to identify exactly which articles need updates
5. **Screenshot Capture**: Playwright captures screenshots from staging (if configured)
6. **Content Generation**: Claude generates updated documentation based on changes
7. **File Writing**: Updated content is written to your docs directory

## Environment Variables

| Variable               | Description                                               |
| ---------------------- | --------------------------------------------------------- |
| `ANTHROPIC_API_KEY`    | Required. Claude API key                                  |
| `ANTHROPIC_MODEL`      | Claude model override (default: claude-sonnet-4-20250514) |
| `STAGING_URL`          | Base URL for staging site                                 |
| `AUTH_METHOD`          | Auth method: email-password, api-key, cookie, none        |
| `AUTH_EMAIL`           | Email for email-password auth                             |
| `AUTH_PASSWORD`        | Password for email-password auth                          |
| `AUTH_API_KEY`         | API key for api-key auth                                  |
| `AUTH_COOKIES`         | JSON array for cookie auth                                |
| `VERCEL_BYPASS_SECRET` | Vercel protection bypass token                            |
| `GIT_DIFF_BASE`        | Override base ref for git diff                            |
| `DRY_RUN`              | Set to "true" to skip file writes                         |

## Examples

See the `examples/` directory for:

- Complete configuration examples
- GitHub Actions workflow templates
- Different framework setups

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT License - see [LICENSE](LICENSE) for details.
