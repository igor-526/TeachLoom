import httpx2

from core.services import WhoamiService
from depends.repositories import get_whoami_repository


def get_whoami_service(client: httpx2.AsyncClient) -> WhoamiService:
    return WhoamiService(get_whoami_repository(client))
