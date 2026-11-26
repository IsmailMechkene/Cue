from fastapi import Depends
from fastapi.testclient import TestClient

from app.auth import issue, verify
from app.config import Settings, get_settings
from app.main import create_app
from app.ratelimit import TokenBuckets, limit


def test_tokens_verify_and_reject_forgeries():
    token = issue("s3cret", device_id="abc", now=1000)
    assert verify(token, "s3cret") == "abc"
    assert verify(token, "other") is None
    dev, ts, sig = token.split(".")
    assert verify(f"evil.{ts}.{sig}", "s3cret") is None
    for junk in ("", "a.b", "a..c", "x.y.z.w"):
        assert verify(junk, "s3cret") is None


def test_token_bucket_refills():
    now = [0.0]
    b = TokenBuckets(per_minute=2, clock=lambda: now[0])
    assert b.take("d") == 0 and b.take("d") == 0
    wait = b.take("d")
    assert 29 < wait <= 30  # one token every 30 s
    assert b.take("other") == 0  # buckets are per device
    now[0] = 31
    assert b.take("d") == 0


def make_client(**overrides) -> TestClient:
    app = create_app()
    settings = Settings(token_secret="test", rate_limit_per_min=2, max_body_bytes=1000, **overrides)
    app.dependency_overrides[get_settings] = lambda: settings

    @app.get("/limited")
    def limited(device: str = Depends(limit)):
        return {"device": device}

    return TestClient(app)


def test_health_device_auth_and_limits():
    client = make_client()
    assert client.get("/health").json()["ok"] is True

    assert client.get("/limited").status_code == 401
    assert client.get("/limited", headers={"authorization": "Bearer nope"}).status_code == 401

    token = client.post("/v1/device", json={"app_version": "0.1.0", "platform": "win32"}).json()["token"]
    headers = {"authorization": f"Bearer {token}"}
    assert client.get("/limited", headers=headers).status_code == 200
    assert client.get("/limited", headers=headers).status_code == 200
    blocked = client.get("/limited", headers=headers)
    assert blocked.status_code == 429
    assert int(blocked.headers["retry-after"]) >= 1


def test_large_bodies_are_refused():
    client = make_client()
    assert client.post("/v1/device", content=b"x" * 2000, headers={"content-type": "application/json"}).status_code == 413


def test_provider_settings():
    s = Settings(ai_provider="bedrock", ai_model="claude-haiku-5-5", ai_fallbacks=True)
    assert s.model_id() == "anthropic.claude-haiku-5-5" and not s.use_fallbacks()
    assert Settings(ai_provider="bedrock", ai_model="us.anthropic.claude-haiku-5-5").model_id() == "us.anthropic.claude-haiku-5-5"
    assert Settings(ai_model="claude-opus-5-5").model_id() == "claude-opus-5-5"
    assert Settings(ai_model="claude-opus-5-5").use_fallbacks()
    assert not Settings(ai_model="claude-haiku-5-5").use_fallbacks()


def test_effort_is_left_out_where_unsupported():
    from app.ai.client import output_config

    assert output_config(Settings(ai_model="claude-haiku-4-5")).keys() == {"format"}
    assert output_config(Settings(ai_model="claude-opus-5-5"))["effort"] == "low"


def test_bedrock_clients():
    import anthropic

    from app.ai.client import _client

    invoke = _client("bedrock", "invoke", None, "eu-north-1", None, "AKIA", "secret", 5.0)
    mantle = _client("bedrock", "mantle", None, "eu-north-1", None, "AKIA", "secret", 5.0)
    assert isinstance(invoke, anthropic.AsyncAnthropicBedrock)
    assert isinstance(mantle, anthropic.AsyncAnthropicBedrockMantle)
    assert Settings(ai_provider="bedrock", ai_model="eu.anthropic.claude-haiku-4-5-20251001-v1:0").effort() is None
