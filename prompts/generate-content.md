You are updating a help documentation article for {{app.name}}.

{{app.description}}

## Article Information

Title: {{frontmatter.title}}
Description: {{frontmatter.description}}
Category: {{article.category}}
Format: {{docFormat}}

## Reason for Update

{{article.reason}}

## Relevant Code Changes

```
{{#if relevantDiff}}
{{relevantDiff}}
{{else}}
No specific diff available - use the update reason to guide changes
{{/if}}
```

## Current Article Content

```{{docFormat}}
{{existingContent}}
```

## Available Screenshots

{{#if screenshots.length}}
Available screenshots for this article:
{{#each screenshots}}

- {{this.name}}: {{this.path}}
  {{/each}}

You can reference these in {{docFormat}} using:
{{#if (eq docFormat "mdx")}}
<Image src="{{screenshots.[0].path}}" alt="description" />
{{else}}
![description]({{screenshots.[0].path}})
{{/if}}
{{else}}
No screenshots available for this category.
{{/if}}

## Instructions

Update the article content based on the code changes. Follow these guidelines:

1. **Preserve the existing format and style** - Match the tone, structure, and formatting of the existing content
2. **Only update what's necessary** - Don't rewrite sections that aren't affected by the changes
3. **Keep it user-focused** - Explain features from the user's perspective, not technical implementation
4. **Use clear, concise language** - Help docs should be easy to scan and understand
5. **Include screenshots where helpful** - Reference available screenshots using appropriate syntax
6. **Maintain frontmatter compatibility** - Don't change the structure, just the body content

If the existing content already accurately describes the current behavior and no updates are needed, return the existing content unchanged.

Return ONLY the updated {{docFormat}} body content (without the frontmatter). Do not include the ```{{docFormat}} code fences in your response.
