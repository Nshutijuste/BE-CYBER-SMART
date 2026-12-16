from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import (
    admin,
    alerts,
    assets,
    auth,
    clients,
    command_center,
    detect,
    extension,
    hardening,
    health,
    institutions,
    invites,
    learn,
    me,
    reports,
    triage,
)
from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import configure_logging
from app.core.security_headers import SecurityHeadersMiddleware

settings = get_settings()
configure_logging("DEBUG" if settings.app_env == "development" else "INFO")

app = FastAPI(title="BE CYBER SMART")
register_error_handlers(app)
app.add_middleware(SecurityHeadersMiddleware)

# Only our own website may call the API with cookies.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_origin_regex=(
        r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$"
        if settings.app_env == "development"
        else None
    ),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token", "Authorization"],
)

app.include_router(health.router, prefix="/api/v1")
app.include_router(auth.router, prefix="/api/v1")
app.include_router(me.router, prefix="/api/v1")
app.include_router(admin.router, prefix="/api/v1")
app.include_router(learn.router, prefix="/api/v1")
app.include_router(triage.router, prefix="/api/v1")
app.include_router(reports.router, prefix="/api/v1")
app.include_router(detect.router, prefix="/api/v1")
app.include_router(alerts.router, prefix="/api/v1")
app.include_router(assets.router, prefix="/api/v1")
app.include_router(command_center.router, prefix="/api/v1")
app.include_router(institutions.router, prefix="/api/v1")
app.include_router(invites.router, prefix="/api/v1")
app.include_router(extension.router, prefix="/api/v1")
app.include_router(clients.router, prefix="/api/v1")
app.include_router(hardening.router, prefix="/api/v1")
