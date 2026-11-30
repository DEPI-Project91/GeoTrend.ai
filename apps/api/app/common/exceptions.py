"""Common exception types rendered as {"error": {"code", "message"}}."""


class AppError(Exception):
    status_code = 400
    code = "BAD_REQUEST"
    message = "Bad request."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        status_code: int | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        self.message = message or self.message
        self.code = code or self.code
        self.status_code = status_code or self.status_code
        self.headers = headers or {}
        super().__init__(self.message)


class WeakPasswordError(AppError):
    status_code = 400
    code = "WEAK_PASSWORD"
    message = "Password does not meet the security requirements."


class InvalidCredentialsError(AppError):
    status_code = 401
    code = "INVALID_CREDENTIALS"
    message = "Invalid email or password."


class EmailNotVerifiedError(AppError):
    status_code = 403
    code = "EMAIL_NOT_VERIFIED"
    message = "Email address has not been verified."


class InvalidOtpError(AppError):
    status_code = 400
    code = "OTP_INVALID"
    message = "The verification code is invalid."


class ExpiredOtpError(AppError):
    status_code = 400
    code = "OTP_EXPIRED"
    message = "The verification code has expired."


class OtpAttemptsExceededError(AppError):
    status_code = 400
    code = "OTP_ATTEMPTS_EXCEEDED"
    message = "Too many incorrect attempts. Request a new verification code."


class UnauthorizedError(AppError):
    status_code = 401
    code = "NOT_AUTHENTICATED"
    message = "Authentication required."


class InvalidRefreshTokenError(AppError):
    status_code = 401
    code = "INVALID_REFRESH_TOKEN"
    message = "Refresh token is invalid or has expired."


class RateLimitedError(AppError):
    status_code = 429
    code = "RATE_LIMITED"
    message = "Too many requests. Please try again later."

    def __init__(self, retry_after: int) -> None:
        super().__init__(headers={"Retry-After": str(max(1, retry_after))})


class ServiceUnavailableError(AppError):
    status_code = 503
    code = "SERVICE_UNAVAILABLE"
    message = "Service temporarily unavailable. Please try again later."


class ForbiddenError(AppError):
    status_code = 403
    code = "FORBIDDEN"
    message = "You do not have permission to perform this action."


class NotFoundError(AppError):
    status_code = 404
    code = "NOT_FOUND"
    message = "Resource not found."


class KycConsentRequiredError(AppError):
    status_code = 400
    code = "KYC_CONSENT_REQUIRED"
    message = "Consent to KYC data processing is required."


class InvalidDocumentTypeError(AppError):
    status_code = 400
    code = "INVALID_DOCUMENT_TYPE"
    message = "Document type must be national_id_front or national_id_back."


class InvalidFileTypeError(AppError):
    status_code = 400
    code = "INVALID_FILE_TYPE"
    message = "Only JPEG, PNG and PDF files are accepted."


class FileTooLargeError(AppError):
    status_code = 413
    code = "FILE_TOO_LARGE"
    message = "File must not exceed 5 MB."


class KycAlreadyVerifiedError(AppError):
    status_code = 400
    code = "KYC_ALREADY_VERIFIED"
    message = "KYC has already been verified."


class InvalidDecisionError(AppError):
    status_code = 400
    code = "INVALID_DECISION"
    message = "A rejection reason is required."
