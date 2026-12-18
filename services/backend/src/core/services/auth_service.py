from core.exceptions import ClientError, UnauthorizedError
from core.protocols.utils import SecurityProtocol
from core.schemas import AuthTokenPair
from core.schemas.api import AuthStatusResponse

TEACHER_SUBJECT = "teacher"
ACCESS_TOKEN_TYPE = "access"
REFRESH_TOKEN_TYPE = "refresh"
PRESENTATIONS_TOKEN_TYPE = "presentations_teacher"

AUTH_DISABLED_DETAIL = "Авторизация по паролю отключена"
INVALID_CREDENTIALS_DETAIL = "Неверный пароль"
UNAUTHORIZED_DETAIL = "Требуется авторизация"


class AuthService:
    """Сервис-владелец доменной логики авторизации единственного преподавателя."""

    def __init__(self, security: SecurityProtocol | None, password_hash: str | None) -> None:
        self._security = security
        self._password_hash = password_hash

    def _require_enabled(self) -> tuple[SecurityProtocol, str]:
        if self._security is None or self._password_hash is None:
            raise ClientError(AUTH_DISABLED_DETAIL)
        return self._security, self._password_hash

    def _validate_token(self, security: SecurityProtocol, token: str | None, expected_type: str) -> None:
        if not token:
            raise UnauthorizedError(UNAUTHORIZED_DETAIL)
        try:
            payload = security.decode_token(token)
        except ValueError as error:
            raise UnauthorizedError(UNAUTHORIZED_DETAIL) from error
        if payload.get("sub") != TEACHER_SUBJECT or payload.get("token_type") != expected_type:
            raise UnauthorizedError(UNAUTHORIZED_DETAIL)

    def _issue_token_pair(self, security: SecurityProtocol) -> AuthTokenPair:
        return AuthTokenPair(
            access_token=security.create_access_token(TEACHER_SUBJECT),
            refresh_token=security.create_refresh_token(TEACHER_SUBJECT),
        )

    def get_status(self, access_token: str | None) -> AuthStatusResponse:
        if self._security is None or self._password_hash is None:
            return AuthStatusResponse(enabled=False, authenticated=True)
        try:
            self._validate_token(self._security, access_token, ACCESS_TOKEN_TYPE)
        except UnauthorizedError:
            return AuthStatusResponse(enabled=True, authenticated=False)
        return AuthStatusResponse(enabled=True, authenticated=True)

    def verify_access(self, access_token: str | None) -> None:
        if self._security is None or self._password_hash is None:
            return
        self._validate_token(self._security, access_token, ACCESS_TOKEN_TYPE)

    def login(self, password: str) -> AuthTokenPair:
        security, password_hash = self._require_enabled()
        if not security.verify_password(password, password_hash):
            raise UnauthorizedError(INVALID_CREDENTIALS_DETAIL)
        return self._issue_token_pair(security)

    def refresh(self, refresh_token: str | None) -> AuthTokenPair:
        security, _ = self._require_enabled()
        self._validate_token(security, refresh_token, REFRESH_TOKEN_TYPE)
        return self._issue_token_pair(security)

    def issue_presentations_token(self) -> str:
        security, _ = self._require_enabled()
        return security.create_presentations_token(TEACHER_SUBJECT)

    def verify_presentations_token(self, token: str | None) -> bool:
        if self._security is None or self._password_hash is None:
            return True
        try:
            self._validate_token(self._security, token, PRESENTATIONS_TOKEN_TYPE)
        except UnauthorizedError:
            return False
        return True
