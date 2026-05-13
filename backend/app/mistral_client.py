import json
import os
from typing import AsyncIterator, Dict

import httpx
from fastapi import HTTPException


class MistralClient:
    def __init__(self) -> None:
        self.api_key = os.getenv("MISTRAL_API_KEY", "").strip()
        self.model = os.getenv("MISTRAL_MODEL", "mistral-small-latest").strip()
        self.base_url = os.getenv("MISTRAL_BASE_URL", "https://api.mistral.ai").rstrip("/")

    async def chat(self, prompt: str, temperature: float = 0.3) -> str:
        if not self.api_key:
            raise HTTPException(status_code=500, detail="Mistral API key is missing")

        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(
                    f"{self.base_url}/v1/chat/completions",
                    headers=self._headers(),
                    json={
                        "model": self.model,
                        "temperature": temperature,
                        "messages": [{"role": "user", "content": prompt}],
                    },
                )
            response.raise_for_status()
            payload = response.json()

            return str(payload["choices"][0]["message"]["content"]).strip()
        except httpx.HTTPStatusError as exc:
            raise HTTPException(
                status_code=500,
                detail=_provider_error_detail(exc.response),
            ) from exc
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
            raise HTTPException(status_code=500, detail="Mistral generation failed") from exc

    async def fake_stream(self, text: str) -> AsyncIterator[str]:
        for token in text.split(" "):
            yield f"data: {json.dumps({'type': 'token', 'value': token + ' '})}\n\n"

        yield f"data: {json.dumps({'type': 'done'})}\n\n"

    def _headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }


def _provider_error_detail(response: httpx.Response) -> str:
    body = response.text.strip().replace("\n", " ")
    if len(body) > 500:
        body = f"{body[:500]}..."

    return f"Mistral generation failed: {response.status_code} {body}".strip()
