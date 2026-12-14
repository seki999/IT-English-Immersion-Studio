# Codex prompt — generate course images

Images are optional: the app shows a labelled placeholder for every missing image.
The work list is `content/manifests/image-requests.json` (rebuild it with `npm run images:requests`).

```text
You are working in the IT-English-Immersion-Studio repository.
Task: generate missing images listed in content/manifests/image-requests.json.

For each request whose file does not exist under public/<path>:
1. Generate the image from `prompt`, honouring `style` and `aspectRatio`.
   - professional-realistic: modern international office, diverse fictional people, natural light
   - isometric-diagram / flat-illustration: clean, readable, no tiny text
   - character-portrait: head and shoulders, fictional person, neutral background
2. Never depict real people, real company logos, real product UIs with readable account data, or text that looks like credentials.
3. Save as WebP (quality ~80), longest side 1280px (portraits 768px), at public/<path>.
4. Add or update an entry in content/manifests/image-manifest.json:
   { "id", "path", "altEn", "altZh", "width", "height", "status": "ready", "source": "generated", "license": "CC0-1.0 (project generated)", "generator": "<tool name>", "createdAt": "<ISO date>" }
5. Run `npm run images:check` and `npm run content:check`. Both must succeed.
6. Commit only the new images and the manifest, on a branch, with a message listing the image ids.
Do not change any other files.
```

See docs/IMAGE_GENERATION_GUIDE.md for size budgets and naming rules.
