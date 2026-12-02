import os
from collections.abc import Iterator
from urllib.parse import urlparse

import pytest
from klab_pytest_toolkit_web import (
    ApiClientFactory,
    RestApiClient,
    WebClient,
    WebClientFactory,
)

BASE_URL = os.environ.get("OPENCLAW_BASE_URL", "http://127.0.0.1:18889")


@pytest.fixture
def api_client() -> Iterator[RestApiClient]:
    with ApiClientFactory().create_rest_client(base_url=BASE_URL) as client:
        yield client


@pytest.fixture
def web_client() -> Iterator[WebClient]:
    with WebClientFactory.create_client(
        client_type="playwright",
        headless=True,
    ) as client:
        yield client


def test_gateway_health_api(api_client: RestApiClient) -> None:
    response = api_client.get("/healthz")

    assert response.status_code == 200
    assert response.json()["ok"] is True
    assert response.json()["status"] == "live"


def test_control_ui_loads_in_playwright(web_client: WebClient) -> None:
    web_client.navigate_to(BASE_URL)

    assert web_client.get_title() == "OpenClaw Control"
    assert urlparse(web_client.get_url()).netloc == urlparse(BASE_URL).netloc
