You are analyzing code changes to determine which help documentation articles need to be updated for {{app.name}}.

{{app.description}}

## Documentation Categories and Articles

{{#each categories}}

### Category: {{this.name}}

- **Articles**: {{join this.articles ", "}}
- **Relevant code paths**: {{join this.codePaths ", "}}

{{/each}}

## Changed Files

{{#each changedFiles}}

- {{this}}
  {{/each}}
  {{#unless changedFiles}}
  No changed files provided.
  {{/unless}}

## Git Diff (truncated if large)

```diff
{{diff}}
```

## Pattern Matching Results

Initial pattern matching identified these categories as potentially affected:
{{join patternMatchedCategories ", "}}

## Your Task

Analyze the code changes and determine:

1. Which documentation categories are actually affected by these changes
2. Which specific articles within those categories need updates
3. Priority of each update (1 = must update, 2 = should update, 3 = minor update)
4. A brief reason why each article is affected
5. Whether any NEW articles should be created (for features not covered by existing docs)

Focus on user-facing changes that would require documentation updates:

- New features or UI changes
- Changed behavior or workflows
- New configuration options
- Breaking changes
- Performance improvements users should know about

Ignore:

- Internal refactoring that doesn't change user-facing behavior
- Bug fixes for issues not documented
- Code cleanup or formatting changes
- Test changes only

For NEW article suggestions:

- Only suggest a new article if there's a significant new feature that doesn't fit in existing docs
- Be conservative - prefer updating existing articles over creating new ones
- New articles require manual approval, so only suggest when truly necessary

IMPORTANT: Only use categories and article slugs that exist in the configuration above. Do not invent new category names.

Respond with valid JSON in this exact format:
{
"affectedCategories": ["category-name-1", "category-name-2"],
"affectedArticles": [
{
"category": "category-name",
"slug": "article-slug",
"reason": "Brief explanation of why this needs updating",
"priority": 1,
"relevantChanges": ["Brief description of relevant change 1", "Change 2"]
}
],
"suggestedNewArticles": [
{
"category": "category-name",
"suggestedSlug": "new-article-slug",
"suggestedTitle": "Title for the New Article",
"rationale": "Why this new article would be useful",
"suggestedTopics": ["Topic 1 to cover", "Topic 2 to cover"]
}
],
"changeSummary": "One paragraph summary of the changes and their documentation impact",
"needsUpdate": true
}

If no documentation updates are needed, set needsUpdate to false and return empty arrays.
If no new articles are needed, return an empty suggestedNewArticles array (this is the expected common case).
