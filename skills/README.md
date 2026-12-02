# Skills

Skills are reusable instructions, not autonomous agents and not permission controls.
The CLI is [`vercel-labs/skills`](https://github.com/vercel-labs/skills), installed as an exact npm dev dependency and locked in `package-lock.json`.

## Discover and add

After installing the project tools with mise and running `mise run skills-install`:

```sh
npm run skills -- find
npm run skills -- add mattpocock/skills --skill <reviewed-skill-name>
```

Before adding a skill:

1. Read its complete `SKILL.md` and any scripts or referenced files.
2. Check its license and source commit.
3. Confirm its instructions and expected tools are compatible with OpenClaw.
4. Review the files and `skills-lock.json` diff, then commit the skill into the repository.

`vercel-labs/skills` is the installer CLI, not a catalog of skills to install. Skills from `mattpocock/skills` should be selected individually. Do not fetch or update skills dynamically in CI or at agent runtime. Mise tool versions do not lock skill content; the Skills CLI's `skills-lock.json` and the committed skill files provide that provenance.

No third-party skills are installed by default in this scaffold. The CLI's detected OpenClaw target and install path must be verified before depending on automatic deployment; meanwhile, treat installed skills as reviewed source files, not as OpenClaw runtime configuration.
