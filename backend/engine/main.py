import uuid
import json
import logging
import asyncio
from typing import Optional, Literal
from fastapi import FastAPI, Request, Response, Cookie, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import ollama

from constants import OLLAMA_MODEL, OLLAMA_URL
from .ebsa_analyzer import SymptomAnalyzer as EBSAAnalyzer
from .pspa_analyzer import SymptomAnalyzer as PSPAAnalyzer
from .spic_analyzer import PresciptionInteractionChecker
from .rag_ingestion import MedicalRAGIngestion
from .memory import ConversationMemory

logger = logging.getLogger(__name__)

ebsa_analyzer = EBSAAnalyzer()
pspa_analyzer = PSPAAnalyzer()
spic_checker = PresciptionInteractionChecker()
rag_ingestion = MedicalRAGIngestion()
_routing_client = ollama.Client(host=OLLAMA_URL)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:4200", "http://127.0.0.1:4200",
        "http://localhost:3000", "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Thread-ID"],
)


# ─── Tool selection model ────────────────────────────────────────────────────

class ToolDecision(BaseModel):
    tool: Literal["ebsa", "pspa", "spic"]


def _auto_route(query: str) -> str:
    """
    Ask the LLM to classify the query and return one of: ebsa | pspa | spic.
    Uses Ollama structured output so the response is always a valid JSON object.
    """
    system = (
        "You are a medical query router. Read the user's query and decide which "
        "specialist tool to invoke. Output ONLY a JSON object with a single key 'tool'.\n\n"
        "Tool definitions:\n"
        "  ebsa  — physical / bodily symptoms, differential diagnosis, medical conditions "
        "(e.g. headache, chest pain, fever, fatigue, neurological, cardiac, GI issues)\n"
        "  pspa  — mental health and psychiatric concerns "
        "(e.g. depression, anxiety, mood swings, trauma, psychosis, sleep/eating disorders)\n"
        "  spic  — drug / medication interaction check "
        "(use ONLY when the user names 2 or more drugs or supplements and asks about interactions)\n\n"
        "When in doubt between ebsa and pspa, prefer ebsa for somatic symptoms and pspa for "
        "emotional or behavioural symptoms."
    )
    try:
        resp = _routing_client.chat(
            model=OLLAMA_MODEL,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": query},
            ],
            format=ToolDecision.model_json_schema(),
            options={"temperature": 0},
        )
        decision = ToolDecision.model_validate_json(resp["message"]["content"])
        return decision.tool
    except Exception:
        logger.warning("Auto-routing failed, defaulting to ebsa")
        return "ebsa"


# ─── Endpoints ──────────────────────────────────────────────────────────────

@app.get("/me")
async def get_user_info(response: Response, user_id: Optional[str] = Cookie(None)):
    if not user_id:
        user_id = str(uuid.uuid4())
        response.set_cookie(key="user_id", value=user_id, max_age=60 * 60 * 24 * 365)
    return {"user_id": user_id}


@app.get("/threads")
async def get_user_threads(user_id: Optional[str] = Cookie(None)):
    if not user_id:
        raise HTTPException(status_code=401, detail="User not identified")
    memory = ConversationMemory(ebsa_analyzer.db_manager, user_id)
    threads = memory.fetch_user_threads()
    logger.info(f"User {user_id} has {len(threads)} thread(s)")
    return threads


@app.get("/thread/{thread_id}")
async def get_thread(thread_id: str, user_id: Optional[str] = Cookie(None)):
    if not user_id:
        raise HTTPException(status_code=404, detail="User not found")
    memory = ConversationMemory(ebsa_analyzer.db_manager, user_id, thread_id)
    return memory.fetch_thread_history()


@app.post("/analyze")
async def analyze(request: Request, user_id: Optional[str] = Cookie(None)):
    data = await request.json()
    user_query = data.get("query", "")
    thread_id = data.get("thread_id", str(uuid.uuid4()))
    tool: str = data.get("tool", "ebsa").lower()

    # Auto mode: let the LLM decide which analyzer to use
    if tool == "auto":
        resolved_tool = _auto_route(user_query)
    else:
        resolved_tool = tool

    async def event_generator():
        yield f"data: {json.dumps({'type': 'tool_selected', 'tool': resolved_tool})}\n\n"

        queue: asyncio.Queue = asyncio.Queue()
        loop = asyncio.get_event_loop()

        def run_sync():
            try:
                if resolved_tool == "pspa":
                    gen = pspa_analyzer.analyze(user_query, user_id, thread_id)
                elif resolved_tool == "spic":
                    gen = spic_checker.interaction_check(user_query, user_id, thread_id)
                else:
                    gen = ebsa_analyzer.analyze(user_query, user_id, thread_id)
                for event in gen:
                    loop.call_soon_threadsafe(queue.put_nowait, event)
            except Exception as exc:
                loop.call_soon_threadsafe(queue.put_nowait, {"type": "error", "message": str(exc)})
            finally:
                loop.call_soon_threadsafe(queue.put_nowait, None)  # sentinel

        future = loop.run_in_executor(None, run_sync)

        while True:
            event = await queue.get()
            if event is None:
                break
            yield f"data: {json.dumps(event)}\n\n"

        await future

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"X-Thread-ID": thread_id},
    )


@app.post("/fetch-analysis")
async def fetch_analysis(request: Request, user_id: Optional[str] = Cookie(None)):
    data = await request.json()
    thread_id = data.get("thread_id")
    if not user_id or not thread_id:
        raise HTTPException(status_code=400, detail="Invalid request")
    memory = ConversationMemory(ebsa_analyzer.db_manager, user_id, thread_id)
    return memory.fetch_final_analysis()


@app.get("/reset-rag")
async def reset_rag():
    rag_ingestion.ingest_pdf_folder("docs")
    rag_ingestion.ingest_medrag_corpus()
    return {"message": "RAG pipeline reset successfully!"}
