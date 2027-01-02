import os
import tempfile

import pytest

# Configure the test environment before the application modules are imported.
_TEST_DB_PATH = os.path.join(tempfile.gettempdir(), f"netrix_test_{os.getpid()}.db")
if "DATABASE_URL" not in os.environ:
    if os.path.exists(_TEST_DB_PATH):
        os.remove(_TEST_DB_PATH)
    os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"
os.environ["SECRET_KEY"] = "test-secret-key-for-ci-0123456789abcdef"
os.environ["AI_PROVIDER"] = "mock"
os.environ["ENVIRONMENT"] = "development"
os.environ["DEBUG"] = "false"
os.environ["DARK_MODE_ENABLED"] = "true"


@pytest.fixture(autouse=True)
def clean_database():
    from app.core.database import engine
    from app.models.database import Base

    Base.metadata.create_all(bind=engine)
    yield
    with engine.begin() as connection:
        for table in reversed(Base.metadata.sorted_tables):
            connection.execute(table.delete())


@pytest.fixture(autouse=True)
def clear_rate_limit_store():
    """Clear the in-memory rate limit store before and after each test
    to prevent 429 leakage between tests that hit rate-limited endpoints."""
    from app.main import _rate_limit_store

    _rate_limit_store.clear()
    yield
    _rate_limit_store.clear()


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from app.main import app

    return TestClient(app)


def create_admin_and_login(client, email="admin@example.com", password="adminpass123"):
    response = client.post(
        "/api/auth/create-admin",
        json={"email": email, "password": password, "full_name": "Admin User"},
    )
    assert response.status_code == 201, response.text
    login = client.post(
        "/api/auth/login",
        data={"username": email, "password": password},
    )
    assert login.status_code == 200, login.text
    return login.json()["access_token"]


def register_and_login(client, email="viewer@example.com", password="viewerpass123", role=None):
    payload = {"email": email, "password": password, "full_name": "Viewer User"}
    if role is not None:
        payload["role"] = role
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 201, response.text
    login = client.post(
        "/api/auth/login",
        data={"username": email, "password": password},
    )
    assert login.status_code == 200, login.text
    return login.json()["access_token"], response.json()
