import hmac
from fastapi import Depends, Header, HTTPException, status

from app.core.config import Settings, get_settings


def verify_internal_service_token(
    x_internal_service_token: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> None:
    """
    Validates X-Internal-Service-Token when require_internal_auth=True
    (used in production when Spring Boot / API Gateway forwards authenticated requests).
    """
    if not settings.require_internal_auth:
        return

    expected = settings.internal_service_token
    if not expected or not x_internal_service_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing internal service authentication token",
        )

    if not hmac.compare_digest(x_internal_service_token.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid internal service authentication token",
        )
