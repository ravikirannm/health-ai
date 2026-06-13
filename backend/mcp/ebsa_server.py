"""
MCP server — Evidence-Based Symptom Analyzer (EBSA)

Exposes two tools:
  analyze_symptoms     — run a full EBSA analysis on a clinical query
  get_thread_history   — retrieve conversation history for a thread

Run standalone:
  python -m mcp.ebsa_server
"""
import sys
import os
import json

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

from mcp.server.fastmcp import FastMCP
from engine.ebsa_analyzer import SymptomAnalyzer
from engine.memory import ConversationMemory

mcp = FastMCP(
    "EBSA — Evidence-Based Symptom Analyzer",
    instructions=(
        "Use analyze_symptoms for physical/medical symptoms such as headache, chest pain, "
        "fever, fatigue, neurological, cardiac, gastrointestinal, or respiratory complaints. "
        "Performs evidence-based differential diagnosis with PubMed and ICD-11 grounding."
    ),
)

_analyzer = SymptomAnalyzer()


@mcp.tool()
def analyze_symptoms(
    query: str,
    user_id: str = "anonymous",
    thread_id: str = "",
) -> dict:
    """
    Analyze physical or medical symptoms and return an evidence-based differential
    diagnosis with PubMed evidence, ICD-11 codes, follow-up questions, and red flags.

    Args:
        query:     Patient's symptom description in natural language.
        user_id:   Caller's user identifier (used for memory continuity).
        thread_id: Conversation thread ID (omit to start a new thread).
    """
    import uuid
    thread_id = thread_id or str(uuid.uuid4())
    events = list(_analyzer.analyze(query, user_id, thread_id))
    done = next((e for e in reversed(events) if e.get("type") == "done"), {})
    return done.get("data", {})


@mcp.tool()
def get_thread_history(
    thread_id: str,
    user_id: str = "anonymous",
) -> list:
    """
    Return the full conversation history for an EBSA thread.

    Args:
        thread_id: The thread UUID to retrieve.
        user_id:   Owner of the thread.
    """
    memory = ConversationMemory(_analyzer.db_manager, user_id, thread_id)
    return memory.fetch_thread_history()


if __name__ == "__main__":
    mcp.run()
