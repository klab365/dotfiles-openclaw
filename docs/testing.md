# Tests

## Contract tests

`mise run test` creates the local `.venv` if needed, installs the pinned packages from `tests/requirements.txt`, and runs the agent-manifest/schema checks directly on the host. No Docker container is used for these tests.

## OpenClaw smoke tests

`mise run smoke-test` starts one OpenClaw container. Its entrypoint runs `mise install` and then `chezmoi apply` against the Chezmoi source copied into the image; this tests actual dotfile provisioning at container startup, not a Dockerfile `COPY` of ready-made OpenClaw targets. The container stays available at `http://127.0.0.1:18789/`; stop it with `mise run smoke-test-stop`.

The instance uses the official digest-pinned OpenClaw image, an isolated container filesystem, and a test-only Gateway token. If `.env` contains `OLLAMA_API_KEY`, Compose passes it to OpenClaw; otherwise the UI and roster still start without a provider credential. Its port is published only on loopback. State is disposable and disappears when stopped.

To include one real Ollama Cloud request in the smoke test:

```sh
cp .env.example .env       # set OLLAMA_API_KEY in this ignored file
mise run smoke-test
```

With a key, `smoke-test` sends one request explicitly overriding the model to `ollama-cloud/minimax-m3`; this is only a smoke-test choice and is not set as the OpenClaw default. Without a key it reports that the model request was skipped. Set `OPENCLAW_SKIP_MODEL_SMOKE=1` to skip the model call even when `.env` contains a key. This consumes Ollama Cloud quota. Do not commit or paste `.env` contents into logs.

`mise run e2e` starts the same single temporary OpenClaw container; its entrypoint installs mise tools and provisions the OpenClaw home with Chezmoi. The pytest suite and `klab-pytest-toolkit-web` Playwright client run directly on the host using `.venv`; Chromium is installed into the local Playwright cache. Its default host port is `18889` so it can run alongside the manual smoke instance. The tests check `/healthz`, the Control UI, native config, and the two-agent roster. Compose and the temporary container are removed when the command exits.

Override the loopback ports if needed:

```sh
OPENCLAW_TEST_PORT=18890 mise run smoke-test  # manual instance; default 18789
OPENCLAW_TEST_PORT=18891 mise run e2e         # E2E instance; default 18889
```

These tests validate startup, native config, roster, API and UI. They explicitly load `.env.example` and clear any inherited Ollama credentials, so PR checks do **not** make an LLM request. They do not prove model-backed agent delegation or external integrations. Never pass production tokens or API keys to this compose setup.
