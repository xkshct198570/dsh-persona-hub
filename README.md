# Persona Routing Hub · 人设路由中枢

[中文](README.zh.md) | English

One place to decide which persona the web app and each QQ bot uses; resolution falls through layer by layer. Personas are plain local txt files, editable and hot-reloaded.

## What it solves

- **Web persona vs QQ persona**: configure both sides once; switching a role takes one click and notifies the memory plugin.
- **Private vs group personas**: resolve from bot to channel to target id, and stop at the first empty layer instead of leaking another persona.
- **"Did it even apply?"**: three tabs expose the routing tree, and route debug names the exact layer that failed.

## Install

- **One command**: `dsh plugin add dsh-persona-hub` (available once published on npm).
- **Local development**: use `link:<absolute repo path>` in plugin management, or `npm link` then link the package.

Requirements: DSH `>=0.2.2-rc.5`, Node `>=22`. A 🎭 entry appears in the sidebar; it takes effect when enabled, no restart needed.

## 60-second quick start

1. Personas: pick the web default persona (confirmation required); switching also notifies the memory plugin.
2. Bots: add a bot (id + platform), set private/group defaults, add per-target bindings if needed.
3. Debug: run route debug; a miss reports one of 11 downgrade reasons.

## Three tabs

| Tab | What it does |
|---|---|
| Personas | Web default persona, import/remove user copies, preview text |
| Bots | Per-bot private/group defaults and target bindings |
| Debug | Route debug, asset directory, hot reload, remote read-only switch |

## Use

1. **Switch the web persona** — *Personas & assets* → set a persona as the DSH default (confirmation required), or edit the DSH card's default persona and save. Switching also sends a role hint to the memory hub when it is installed; otherwise it is skipped silently.
2. **Bot subjects** — *Subjects & channels* → add a subject (bot id + platform), set a default persona for private and group channels, or add target-specific bindings. Resolution order: `binding[target_id]` → `channel default` → `null` (no fallback to another layer).
3. **Assets** — persona bodies are plain UTF-8 text without front matter; display name, avatar and description live in `meta.json`. User copies can be imported/deleted from the panel; shipped personas are read-only and can only be overridden by a user copy.
4. **Debug** — *Debug & settings* → *Resolve once* runs the current configuration and shows either the matched persona or one of the 11 reason codes (missing source, unknown subject, platform mismatch, empty layer default, missing asset, …).
5. **Hot reload** — watches the asset directory and `meta.json` (150 ms debounce); with watching off, use **Reload** in the panel header to clear the cache and reread.

Subagent sessions do not receive the web persona: the hook checks session metadata (`origin='subagent'` via `agents.currentInitiator()`); the main session still gets it, and a failed check fails open.

## Configuration

`dsh` is edited in *Personas & assets*; `bots` in *Subjects & channels*; `assets` and `panel` in *Debug & settings*.

| Field | Default | Meaning | Applies |
|---|---|---|---|
| `dsh.enabled` | `true` | Inject a web persona; off = asset management only | immediately |
| `dsh.defaultPersona` | `'bigfish'` | Current web persona key | immediately |
| `bots.<id>.enabled` | `true` | Subject master switch | immediately |
| `bots.<id>.platform` | `'qq'` | Must equal the queried `source`; `dsh` is reserved | immediately |
| `bots.<id>.private.enabled` | `true` | Private-channel switch | immediately |
| `bots.<id>.private.defaultPersona` | `''` | Private fallback; empty = `null` | immediately |
| `bots.<id>.private.bindings` | `{}` | `target_id → persona key`; highest priority | immediately |
| `bots.<id>.group.enabled` | `true` | Group-channel switch | immediately |
| `bots.<id>.group.defaultPersona` | `''` | Group fallback; empty = `null` | immediately |
| `bots.<id>.group.bindings` | `{}` | `target_id → persona key` | immediately |
| `assets.dir` | `''` | Persona body directory; empty = `$DSH_HOME/persona-hub/prompts` | immediately |
| `assets.watch` | `true` | Watch assets and meta; off = reload only from the panel | immediately |
| `panel.allowRemote` | `false` | Allow non-loopback access to `/persona-hub/api/*` | immediately |
| `panel.pollMs` | `60000` | Panel refresh interval (5000–600000 ms) | immediately |
| `panel.tab` | `'personas'` | Initial panel tab (`personas` / `bots` / `debug`) | immediately |

Bot ids accept letters, digits and `. _ : -` (numeric QQ ids work), up to 128 characters. Binding values must be valid persona keys (`^[a-z][a-z0-9_-]{0,31}$`).

## Standalone and coexistence

- Standalone: the memory hub is optional. Every `whaleMemory` call is guarded; if the plugin is absent or throws, persona routing and the panel still work and `memoryHinted` is simply false.
- With Whale Memory installed: persona registers `systemPrompt.section` name `persona-hub:persona` order 10; Whale Memory registers `systemPrompt.context` name `whale-memory:recall` order 100. Different registries, names and services; no key overlap. The persona only sends `roleId`; the workspace is derived by the memory hub from the session cwd, so role switches cannot bleed another workspace.
- Asset safety: when `assets.dir` points at the package's shipped `personas/` directory (including through a symlink), import/delete return 409 and the shipped `bigfish` asset cannot be modified.

## Privacy and limits

- Reads local files only: **no network request**, no memory writes, does not take over QQ message flow.
- Persona body is capped at **200,000 characters**; oversized bodies are rejected.
- Persona keys are `[a-z][a-z0-9_-]{0,31}`; no directories, traversal or non-ASCII keys.
- The panel API is loopback-only by default; confirm the network boundary before enabling remote access.
- The open-source package ships one persona, `bigfish`. Other personas are user assets and are not part of the package.

## Uninstall

Uninstalling the plugin does not delete user data. Deleting `$DSH_HOME/persona-hub/` removes imported persona bodies, `meta.json`, and the cross-process `config.json`. The web client then falls back to no extra persona and a Python gateway falls back to its old logic; chat continues.

## Feedback

- Installation or runtime problems: use the "Install report" template with DSH/plugin versions, OS, install method and the exact error.
- Bugs: use the "Bug" template with reproduction steps and logs.
- Feature ideas: use the "Feature request" template.
- General questions: use [Discussions](https://github.com/xkshct198570/dsh-persona-hub/discussions).
- Never upload persona text; mask group ids and avatars in screenshots.

## Development

```bash
npm test                      # 171 tests: host / resolver / routes / store / hook / client
npm run check                 # manifest / exports / files / forbidden-pattern scan
node scripts/i18n-check.mjs   # locale single source: keys, placeholders, generated client block
node --check lib/client.js    # client bundle syntax gate
```

`lib/client.js` is built from `lib/client-src/` by `node scripts/build-client.mjs`; commit the rebuilt artifact. Locale strings are generated from `locale/{zh,en}.json` by `node scripts/i18n-check.mjs --write`; do not edit the generated block by hand.

## License

MIT.
