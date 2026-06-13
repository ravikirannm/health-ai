"""
MCP server — Smart Prescription Interaction Checker (SPIC)

Exposes two tools:
  check_drug_interactions  — check interactions between drugs/medications
  get_thread_history       — retrieve conversation history for a thread

Run standalone:
  python -m mcp.spic_server
"""
import sys
import os
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

from mcp.server.fastmcp import FastMCP
from engine.spic_analyzer import PresciptionInteractionChecker
from engine.memory import ConversationMemory

mcp = FastMCP(
    "SPIC — Smart Prescription Interaction Checker",
    instructions=(
        "Use check_drug_interactions ONLY when the user names two or more drugs, medications, "
        "or supplements and asks about interactions, side effects of combining them, or safety "
        "of co-administration. "
        "Resolves brand names to active molecules via web search, checks RxNorm and OpenFDA, "
        "retrieves PubMed evidence, and flags unrecognised substances as pseudoscience where appropriate."
    ),
)

_checker = PresciptionInteractionChecker()


@mcp.tool()
def check_drug_interactions(
    query: str,
    user_id: str = "anonymous",
    thread_id: str = "",
) -> dict:
    """
    Check interactions between drugs or medications named in the query.
    Returns severity ratings (NONE/LOW/MODERATE/HIGH/CONTRAINDICATED) for each drug pair,
    RxNorm and OpenFDA data, PICO-formatted PubMed evidence, pseudoscience flags for
    unverifiable substances, and clickable source links.

    Args:
        query:     User query naming the drugs (e.g. "Warfarin 5mg and Aspirin 100mg").
        user_id:   Caller's user identifier (used for memory continuity).
        thread_id: Conversation thread ID (omit to start a new thread).
    """
    tid = thread_id or str(uuid.uuid4())
    events = list(_checker.interaction_check(query, user_id, tid))
    done = next((e for e in reversed(events) if e.get("type") == "done"), {})
    return done.get("data", {})


@mcp.tool()
def get_thread_history(
    thread_id: str,
    user_id: str = "anonymous",
) -> list:
    """
    Return the full conversation history for a SPIC thread.

    Args:
        thread_id: The thread UUID to retrieve.
        user_id:   Owner of the thread.
    """
    memory = ConversationMemory(_checker.db_manager, user_id, thread_id)
    return memory.fetch_thread_history()


if __name__ == "__main__":
    mcp.run()
