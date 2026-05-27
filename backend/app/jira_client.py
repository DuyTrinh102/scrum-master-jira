from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Iterable

import httpx

from .config import settings


def parse_jira_datetime(value: str | None) -> datetime | None:
    """Parse các định dạng ngày giờ của Jira về datetime có timezone.

    Jira trả về dạng như '2023-01-31T10:00:00.000+0000' hoặc '...Z'.
    """
    if not value:
        return None
    v = value.strip()
    # Chuẩn hóa 'Z' -> +00:00
    v = re.sub(r"Z$", "+00:00", v)
    # Chèn dấu ':' vào offset dạng +0000 -> +00:00
    m = re.search(r"([+-]\d{2})(\d{2})$", v)
    if m:
        v = v[: m.start()] + f"{m.group(1)}:{m.group(2)}"
    try:
        return datetime.fromisoformat(v)
    except ValueError:
        try:
            return datetime.strptime(value, "%Y-%m-%dT%H:%M:%S.%f%z")
        except ValueError:
            return None


class JiraError(RuntimeError):
    pass


class JiraClient:
    """Client tối giản cho Jira Server / Data Center (xác thực bằng PAT)."""

    def __init__(
        self,
        base_url: str | None = None,
        pat: str | None = None,
        verify_ssl: bool | None = None,
        story_points_field: str | None = None,
        timeout: float = 30.0,
    ) -> None:
        self.base_url = (base_url or settings.jira_base_url).rstrip("/")
        self.pat = pat if pat is not None else settings.jira_pat
        self.verify_ssl = settings.jira_verify_ssl if verify_ssl is None else verify_ssl
        self._story_points_field = (
            story_points_field
            if story_points_field is not None
            else (settings.jira_story_points_field or None)
        )
        self._client = httpx.Client(
            base_url=self.base_url,
            headers={
                "Authorization": f"Bearer {self.pat}",
                "Accept": "application/json",
                "Content-Type": "application/json",
            },
            verify=self.verify_ssl,
            timeout=timeout,
        )

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> "JiraClient":
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    # ---- low level ----
    def _get(self, path: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        try:
            resp = self._client.get(path, params=params)
        except httpx.HTTPError as e:  # mạng/timeout/SSL
            raise JiraError(f"Không kết nối được tới Jira: {e}") from e
        if resp.status_code == 401:
            raise JiraError("Xác thực thất bại (401). Kiểm tra lại JIRA_PAT.")
        if resp.status_code == 403:
            raise JiraError("Không có quyền truy cập (403). PAT có thể thiếu quyền.")
        if resp.status_code >= 400:
            raise JiraError(f"Jira trả về lỗi {resp.status_code}: {resp.text[:300]}")
        return resp.json()

    def _paginate(self, path: str, params: dict[str, Any] | None = None) -> Iterable[dict]:
        params = dict(params or {})
        start_at = 0
        page_size = 50
        while True:
            params.update({"startAt": start_at, "maxResults": page_size})
            data = self._get(path, params)
            values = data.get("values") or data.get("issues") or []
            yield from values
            is_last = data.get("isLast")
            total = data.get("total")
            start_at += len(values)
            if not values:
                break
            if is_last is True:
                break
            if total is not None and start_at >= total:
                break
            if is_last is None and len(values) < page_size:
                break

    # ---- public API ----
    def myself(self) -> dict[str, Any]:
        """Kiểm tra kết nối: trả về thông tin user hiện tại."""
        return self._get("/rest/api/2/myself")

    def get_boards(self, board_type: str = "scrum") -> list[dict]:
        params = {}
        if board_type:
            params["type"] = board_type
        return list(self._paginate("/rest/agile/1.0/board", params))

    def get_sprints(self, board_id: int) -> list[dict]:
        return list(self._paginate(f"/rest/agile/1.0/board/{board_id}/sprint"))

    def resolve_story_points_field(self) -> str | None:
        """Trả về id (customfield_xxx) của field ước lượng.

        Cho phép cấu hình JIRA_STORY_POINTS_FIELD bằng id (customfield_xxx) hoặc bằng
        tên hiển thị (vd 'Ticket Point', 'Story Points'). Tên sẽ được tra cứu sang id.
        """
        configured = self._story_points_field

        # Đã là id custom field -> dùng luôn
        if configured and configured.startswith("customfield_"):
            return configured

        fields = self._get("/rest/api/2/field")

        # Nếu cấu hình bằng tên -> map sang id
        if configured:
            wanted = configured.strip().lower()
            for f in fields:
                if (f.get("name") or "").strip().lower() == wanted or f.get("id") == configured:
                    self._story_points_field = f.get("id")
                    return self._story_points_field
            return configured  # không tìm thấy, giữ nguyên giá trị cấu hình

        # Tự động dò theo các tên thường gặp
        candidates = (
            "story points",
            "story point estimate",
            "ticket point",
            "ticket points",
            "points",
        )
        for f in fields:
            if (f.get("name") or "").strip().lower() in candidates:
                self._story_points_field = f.get("id")
                return self._story_points_field
        return None

    def search_issues(self, jql: str, fields: list[str] | None = None) -> list[dict]:
        """Tìm kiếm issue bằng JQL (REST API /rest/api/2/search)."""
        params: dict[str, Any] = {"jql": jql}
        if fields:
            params["fields"] = ",".join(fields)
        return list(self._paginate("/rest/api/2/search", params))

    def get_sprint_issues(self, sprint_id: int) -> list[dict]:
        sp_field = self.resolve_story_points_field()
        fields = [
            "summary",
            "status",
            "issuetype",
            "assignee",
            "created",
            "updated",
            "resolutiondate",
        ]
        if sp_field:
            fields.append(sp_field)
        params = {"fields": ",".join(fields)}
        return list(self._paginate(f"/rest/agile/1.0/sprint/{sprint_id}/issue", params))
