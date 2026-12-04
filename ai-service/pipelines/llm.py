import os
import httpx


def complete(messages):
    with httpx.Client(timeout=30.0) as client:
        response = client.post("https://api.mistral.ai/v1/chat/completions",
            headers={"Authorization": "Bearer " + os.environ["LLM_API_KEY"]},
            json={"model": os.getenv("LLM_MODEL", "mistral-small-latest"), "messages": messages,
                  "temperature": 0, "response_format": {"type": "json_object"}})
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]
