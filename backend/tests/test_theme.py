"""Tests for the theme preference API endpoints."""
import pytest


def test_get_theme_default(client, auth_token):
    """GET /api/settings/theme should return 'system' by default."""
    headers = {"Authorization": f"Bearer {auth_token}"}
    response = client.get("/api/settings/theme", headers=headers)
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["theme_preference"] == "system"


def test_put_theme_to_dark(client, auth_token):
    """PUT /api/settings/theme with 'dark' should persist."""
    headers = {"Authorization": f"Bearer {auth_token}"}
    response = client.put(
        "/api/settings/theme",
        json={"theme_preference": "dark"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["theme_preference"] == "dark"


def test_put_theme_to_light(client, auth_token):
    """PUT /api/settings/theme with 'light' should persist."""
    headers = {"Authorization": f"Bearer {auth_token}"}
    response = client.put(
        "/api/settings/theme",
        json={"theme_preference": "light"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["theme_preference"] == "light"


def test_put_theme_to_system(client, auth_token):
    """PUT /api/settings/theme with 'system' should persist."""
    headers = {"Authorization": f"Bearer {auth_token}"}
    # First set to dark, then back to system
    client.put("/api/settings/theme", json={"theme_preference": "dark"}, headers=headers)
    response = client.put(
        "/api/settings/theme",
        json={"theme_preference": "system"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    data = response.json()
    assert data["theme_preference"] == "system"


def test_put_theme_invalid_value(client, auth_token):
    """PUT /api/settings/theme with invalid value should return 422."""
    headers = {"Authorization": f"Bearer {auth_token}"}
    response = client.put(
        "/api/settings/theme",
        json={"theme_preference": "neon"},
        headers=headers,
    )
    assert response.status_code == 422, response.text


def test_theme_requires_auth(client):
    """Theme endpoints should require authentication."""
    response = client.get("/api/settings/theme")
    assert response.status_code == 401, response.text

    response = client.put(
        "/api/settings/theme",
        json={"theme_preference": "dark"},
    )
    assert response.status_code == 401, response.text


def test_theme_persists_across_requests(client, auth_token):
    """Theme preference should persist in the database across requests."""
    headers = {"Authorization": f"Bearer {auth_token}"}

    # Set to dark
    client.put(
        "/api/settings/theme",
        json={"theme_preference": "dark"},
        headers=headers,
    )

    # Get should return dark
    response = client.get("/api/settings/theme", headers=headers)
    assert response.status_code == 200
    assert response.json()["theme_preference"] == "dark"

    # Get again (new request) should still return dark
    response = client.get("/api/settings/theme", headers=headers)
    assert response.status_code == 200
    assert response.json()["theme_preference"] == "dark"


@pytest.fixture
def auth_token(client):
    """Create an admin user and return an access token."""
    from tests.conftest import create_admin_and_login
    return create_admin_and_login(client)
