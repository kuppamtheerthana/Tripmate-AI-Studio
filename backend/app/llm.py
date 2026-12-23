from __future__ import annotations

import json
import logging
import re
from typing import TypeVar

from google import genai
from google.genai import types as genai_types
from langchain_core.prompts import ChatPromptTemplate
from langchain_groq import ChatGroq
from pydantic import BaseModel

from .config import get_settings

logger = logging.getLogger("tripmate.llm")

T = TypeVar("T", bound=BaseModel)

_cached_gemini_client: genai.Client | None = None


def _get_gemini_client(api_key: str) -> genai.Client:
    global _cached_gemini_client
    if _cached_gemini_client is None:
        _cached_gemini_client = genai.Client(api_key=api_key)
    return _cached_gemini_client


def _strip_json_fences(raw: str) -> str:
    trimmed = raw.strip()
    if trimmed.startswith("```"):
        trimmed = re.sub(r"^```(?:json)?\s*", "", trimmed, flags=re.IGNORECASE)
        trimmed = re.sub(r"\s*```$", "", trimmed)
    return trimmed.strip()


def _is_model_not_found_error(exc: Exception) -> bool:
    status = getattr(exc, "status_code", None) or getattr(exc, "status", None)
    if status == 404:
        return True
    msg = str(exc)
    return bool(re.search(r"model_not_found|does not exist|decommissioned", msg, flags=re.IGNORECASE))


async def generate_structured_output(
    *,
    system_instruction: str,
    user_prompt: str,
    schema_model: type[T],
    temperature: float = 0.25,
) -> tuple[T, str]:
    """Generate a Pydantic-validated object using Groq + LangChain, with Gemini fallback.

    Returns:
        (validated_model, engine_label)
    """
    settings = get_settings()

    # 1. Primary path: Groq LLM via LangChain with Pydantic structured output
    groq_key = settings.groq_api_key.strip()
    if groq_key:
        candidate_models = settings.groq_candidate_models
        prompt_template = ChatPromptTemplate.from_messages(
            [
                ("system", "{system_instruction}"),
                ("human", "{user_prompt}"),
            ]
        )

        for idx, model_name in enumerate(candidate_models):
            try:
                llm = ChatGroq(
                    api_key=groq_key,
                    model=model_name,
                    temperature=temperature,
                    max_retries=1,
                )
                chain = prompt_template | llm.with_structured_output(schema_model)
                result = await chain.ainvoke(
                    {
                        "system_instruction": system_instruction,
                        "user_prompt": user_prompt,
                    }
                )
                if isinstance(result, schema_model):
                    return result, f"Groq ({model_name})"
                if isinstance(result, dict):
                    return schema_model.model_validate(result), f"Groq ({model_name})"
                raise ValueError("Unexpected structured output type from Groq.")
            except Exception as exc:
                if _is_model_not_found_error(exc) and idx < len(candidate_models) - 1:
                    logger.warning("Groq model %s unavailable; trying next candidate.", model_name)
                    continue
                # Never log API keys or raw credentials
                logger.warning(
                    "Groq (%s) failed (%s); falling back to Gemini.",
                    model_name,
                    type(exc).__name__,
                )
                break

    # 2. Safe fallback: Google Gemini structured JSON output
    gemini_key = settings.gemini_api_key.strip()
    if not gemini_key:
        raise RuntimeError(
            "No AI provider credentials are configured on the backend. "
            "Set GROQ_API_KEY (primary) or GEMINI_API_KEY (fallback) in the environment."
        )

    client = _get_gemini_client(gemini_key)
    full_prompt = (
        f"{user_prompt}\n\n"
        "Respond strictly with valid JSON matching the required schema (camelCase field names)."
    )

    response = await client.aio.models.generate_content(
        model=settings.gemini_model,
        contents=full_prompt,
        config=genai_types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temperature,
            response_mime_type="application/json",
            response_schema=schema_model,
        ),
    )

    parsed_obj = getattr(response, "parsed", None)
    if isinstance(parsed_obj, schema_model):
        return parsed_obj, f"Gemini fallback ({settings.gemini_model})"
    if isinstance(parsed_obj, dict):
        validated = schema_model.model_validate(parsed_obj)
        return validated, f"Gemini fallback ({settings.gemini_model})"

    raw_text = (response.text or "").strip()
    if not raw_text:
        raise RuntimeError("Gemini fallback returned an empty response.")

    parsed = json.loads(_strip_json_fences(raw_text))
    validated = schema_model.model_validate(parsed)
    return validated, f"Gemini fallback ({settings.gemini_model})"
