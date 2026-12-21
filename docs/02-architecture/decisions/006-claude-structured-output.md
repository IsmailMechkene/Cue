# 006: Claude with structured output, validated on the server

**Status:** Accepted

## Context
The model's answer drives the cursor. Free text can't be trusted to name a control that exists.

## Decision
- The model is **Claude**, called through the Claude API or Amazon Bedrock (`AI_PROVIDER`). The
  default is Claude Haiku 4.5 on Bedrock in eu-north-1, chosen for cost and latency; a larger model
  is a config change (`AI_MODEL`).
- The model fills a fixed JSON schema (`MODEL_SCHEMA`): `say` first, so it can be streamed and
  spoken before targeting finishes, then target, `irreversible`, `steps`, `kind`, `follow_ups`.
- `server/app/ai/parse.py` validates every answer against the snapshot: an `element_id` must exist,
  a point must be inside the image. Anything else becomes a safe "I couldn't find that" answer.

## Consequences
- The client never receives a target that doesn't exist.
- Malformed or refused answers degrade to "not found" instead of errors.
- Changing the model is measured with the evaluation suite before it ships (`06-tests/evaluation.md`).
