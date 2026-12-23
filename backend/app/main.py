from __future__ import annotations

import asyncio
import hmac
import json
import logging
import os
import uuid
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from .assistant import run_assistant_update
from .compare import run_destination_comparison
from .config import get_settings
from .graph import build_initial_state, build_travel_graph
from .schemas import (
    CheckpointListResponse,
    CheckpointSummary,
    CompareRequest,
    CompareResponse,
    ResumeRequest,
    TripChatRequest,
    TripChatResponse,
    TripGenerateRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger("tripmate.api")


def _sse_frame(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def verify_internal_token(
    x_internal_service_token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    """Protect all /api/* routes so only the Express proxy can invoke FastAPI."""
    expected = get_settings().internal_service_token.strip()
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="Internal service authentication is not configured on FastAPI.",
        )
    if not x_internal_service_token or not hmac.compare_digest(x_internal_service_token, expected):
        raise HTTPException(
            status_code=403,
            detail="Forbidden: Invalid internal service token.",
        )


def _require_user_uid_header(
    x_tripmate_user_uid: str | None = Header(default=None, alias="X-TripMate-User-Uid"),
) -> str:
    uid = (x_tripmate_user_uid or "").strip()
    if not uid:
        raise HTTPException(
            status_code=401,
            detail="Unauthorized: Missing authenticated user identifier.",
        )
    return uid


async def _verify_thread_ownership(thread_id: str, caller_uid: str) -> dict[str, Any]:
    """Load latest checkpoint state and verify owner_uid matches caller_uid."""
    if app.state.checkpointer is None:
        raise HTTPException(
            status_code=503,
            detail="PostgreSQL checkpointer is not connected; checkpoint access is unavailable.",
        )

    graph = build_travel_graph(checkpointer=app.state.checkpointer)
    config = {"configurable": {"thread_id": thread_id}}
    latest = await graph.aget_state(config)
    values = getattr(latest, "values", None) or {}
    if not values:
        raise HTTPException(
            status_code=404,
            detail="No workflow checkpoint found for this thread.",
        )

    owner_uid = str(values.get("owner_uid") or "").strip()
    if not owner_uid or not hmac.compare_digest(owner_uid, caller_uid):
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You do not have access to this workflow thread.",
        )
    return values


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if settings.langgraph_strict_msgpack:
        os.environ.setdefault("LANGGRAPH_STRICT_MSGPACK", "true")

    app.state.pool = None
    app.state.checkpointer = None
    pg_uri = settings.postgres_uri

    if pg_uri:
        try:
            pool = AsyncConnectionPool(
                conninfo=pg_uri,
                min_size=1,
                max_size=10,
                kwargs={
                    "autocommit": True,
                    "row_factory": dict_row,
                    "prepare_threshold": 0,
                },
                open=False,
            )
            await pool.open()
            checkpointer = AsyncPostgresSaver(pool)
            await checkpointer.setup()
            app.state.pool = pool
            app.state.checkpointer = checkpointer
            logger.info("LangGraph AsyncPostgresSaver initialized successfully.")
        except Exception as exc:
            logger.warning(
                "PostgreSQL checkpointer unavailable at startup (%s); running without persistent checkpoints.",
                type(exc).__name__,
            )
    else:
        logger.warning("No DATABASE_URL/SQL_* configured; running without PostgreSQL checkpoints.")

    try:
        yield
    finally:
        if app.state.pool is not None:
            await app.state.pool.close()
            logger.info("PostgreSQL checkpointer pool closed.")


settings = get_settings()

app = FastAPI(
    title="TripMate AI — Multi-Agent FastAPI Service",
    version="1.0.0",
    description=(
        "Internal Python FastAPI service powering TripMate AI with Pydantic v2 validation, "
        "LangChain + Groq LLM (+ Gemini fallback), Tavily & AviationStack integrations, "
        "LangGraph multi-agent orchestration, and PostgreSQL thread checkpointing."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Internal-Service-Token", "X-TripMate-User-Uid"],
)


@app.get("/health")
async def health() -> dict[str, Any]:
    s = get_settings()
    return {
        "ok": True,
        "service": "tripmate-fastapi",
        "checkpointerConnected": app.state.checkpointer is not None,
        "internalAuthConfigured": bool(s.internal_service_token.strip()),
        "providers": {
            "groqConfigured": bool(s.groq_api_key.strip()),
            "geminiFallbackConfigured": bool(s.gemini_api_key.strip()),
            "tavilyConfigured": bool(s.tavily_api_key.strip()),
            "aviationStackConfigured": bool(s.aviationstack_api_key.strip()),
        },
    }


async def _stream_graph_run(
    *,
    thread_id: str,
    input_state: dict[str, Any] | None,
    checkpoint_id: str | None = None,
) -> AsyncIterator[str]:
    queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()
    loop = asyncio.get_running_loop()

    def emit_progress(event: dict[str, Any]) -> None:
        loop.call_soon_threadsafe(queue.put_nowait, {"kind": "progress", "data": event})

    graph = build_travel_graph(
        checkpointer=app.state.checkpointer,
        emit_progress=emit_progress,
    )
    configurable: dict[str, Any] = {"thread_id": thread_id}
    if checkpoint_id:
        configurable["checkpoint_id"] = checkpoint_id
    config = {"configurable": configurable}

    async def runner() -> None:
        try:
            final_state = await graph.ainvoke(input_state, config=config)
            final_plan = (final_state or {}).get("final_plan")
            if not final_plan:
                raise RuntimeError("Workflow completed without producing a travel plan.")
            checkpoints = final_plan.get("agentSteps") or []
            orig_prompt = str(((final_state or {}).get("request") or {}).get("prompt") or "")
            queue.put_nowait(
                {
                    "kind": "complete",
                    "data": {
                        "threadId": thread_id,
                        "prompt": orig_prompt,
                        "plan": final_plan,
                        "checkpoints": checkpoints,
                        "checkpointed": app.state.checkpointer is not None,
                    },
                }
            )
        except Exception as exc:
            logger.exception("Workflow execution failed for thread_id=%s", thread_id)
            queue.put_nowait({"kind": "error", "data": {"error": str(exc)}})
        finally:
            queue.put_nowait(None)

    task = asyncio.create_task(runner())
    try:
        while True:
            item = await queue.get()
            if item is None:
                break
            yield _sse_frame(item["kind"], item["data"])
    finally:
        if not task.done():
            task.cancel()


@app.post("/api/trips/generate-stream", dependencies=[Depends(verify_internal_token)])
async def generate_trip_stream(
    req: TripGenerateRequest,
    x_tripmate_user_uid: str | None = Header(default=None, alias="X-TripMate-User-Uid"),
) -> StreamingResponse:
    if not req.prompt.strip() and not req.destination.strip():
        raise HTTPException(
            status_code=400,
            detail="Enter a travel request or destination to start planning.",
        )

    # Always prefer server-verified owner UID header from Express over body field
    verified_owner = (x_tripmate_user_uid or req.ownerUid or "").strip() or None
    safe_req = req.model_copy(update={"ownerUid": verified_owner})

    thread_id = safe_req.threadId or f"trip_{uuid.uuid4()}"
    initial_state = build_initial_state(safe_req, thread_id)

    return StreamingResponse(
        _stream_graph_run(thread_id=thread_id, input_state=initial_state),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/trips/{thread_id}/resume", dependencies=[Depends(verify_internal_token)])
async def resume_trip_stream(
    thread_id: str,
    body: ResumeRequest | None = None,
    caller_uid: str = Depends(_require_user_uid_header),
) -> StreamingResponse:
    await _verify_thread_ownership(thread_id, caller_uid)

    checkpoint_id = body.checkpointId if body else None
    return StreamingResponse(
        _stream_graph_run(
            thread_id=thread_id,
            input_state=None,
            checkpoint_id=checkpoint_id,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get(
    "/api/trips/{thread_id}/checkpoints",
    response_model=CheckpointListResponse,
    dependencies=[Depends(verify_internal_token)],
)
async def get_thread_checkpoints(
    thread_id: str,
    caller_uid: str = Depends(_require_user_uid_header),
) -> CheckpointListResponse:
    await _verify_thread_ownership(thread_id, caller_uid)

    graph = build_travel_graph(checkpointer=app.state.checkpointer)
    config = {"configurable": {"thread_id": thread_id}}
    items: list[CheckpointSummary] = []

    try:
        async for snapshot in graph.aget_state_history(config, limit=25):
            values = snapshot.values or {}
            snap_cfg = (snapshot.config or {}).get("configurable") or {}
            parent_cfg = (snapshot.parent_config or {}).get("configurable") or {}
            items.append(
                CheckpointSummary(
                    threadId=thread_id,
                    checkpointId=snap_cfg.get("checkpoint_id"),
                    parentCheckpointId=parent_cfg.get("checkpoint_id"),
                    nextNodes=list(snapshot.next or []),
                    createdAt=str(snapshot.created_at) if snapshot.created_at else None,
                    stepCount=len(values.get("steps") or []),
                    destination=values.get("resolved_destination") or None,
                    hasFinalPlan=bool(values.get("final_plan")),
                )
            )
    except Exception as exc:
        logger.warning("Failed to inspect checkpoint history (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=500,
            detail="Unable to load workflow checkpoint history.",
        ) from exc

    return CheckpointListResponse(
        threadId=thread_id,
        checkpoints=items,
        source="postgres",
    )


@app.post(
    "/api/trips/chat",
    response_model=TripChatResponse,
    dependencies=[Depends(verify_internal_token)],
)
async def chat_update_trip(req: TripChatRequest) -> TripChatResponse:
    try:
        return await run_assistant_update(req)
    except Exception as exc:
        logger.exception("Chat update failed")
        raise HTTPException(
            status_code=500,
            detail="Unable to update your travel plan right now.",
        ) from exc


@app.post(
    "/api/trips/compare",
    response_model=CompareResponse,
    dependencies=[Depends(verify_internal_token)],
)
async def compare_two_destinations(req: CompareRequest) -> CompareResponse:
    try:
        return await run_destination_comparison(req)
    except Exception as exc:
        logger.exception("Destination comparison failed")
        raise HTTPException(
            status_code=500,
            detail="Unable to compare destinations right now.",
        ) from exc
