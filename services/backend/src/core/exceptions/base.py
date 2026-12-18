class AppError(Exception):
    pass


class ClientError(AppError):
    pass


class AlreadyExistsError(ClientError):
    pass


class ServiceUnavailableError(ClientError):
    pass


class NotFoundError(AppError):
    pass


class UnauthorizedError(AppError):
    pass
