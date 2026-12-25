import httpx2

from repositories.whoami_repository import WhoamiRepository


def get_whoami_repository(client: httpx2.AsyncClient) -> WhoamiRepository:
    return WhoamiRepository(client)
