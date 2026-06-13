"""
MCP server — Psychiatric Symptom Pattern Analyzer (PSPA)

Exposes two tools:
  analyze_psychiatric  — run a full PSPA analysis including risk assessment
  get_thread_history   — retrieve conversation history for a thread

Run standalone:
  python -m mcp.pspa_server
"""
import sys
import os
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))

from mcp.server.fastmcp import FastMCP
from engine.pspa_analyzer import SymptomAnalyzer
from engine.memory import ConversationMemory

mcp = FastMCP(
    "PSPA — Psychiatric Symptom Pattern Analyzer",
    instructions=(
        "Use analyze_psychiatric for mental health and psychiatric concerns such as depression, "
        "anxiety, mood disorders, trauma, PTSD, psychosis, OCD, eating disorders, sleep disorders, "
        "substance use, or any emotional or behavioural distress. "
        "Always includes a mandatory safety/risk triage as Step 0 of every assessment."
    ),
)

_analyzer = SymptomAnalyzer()


@mcp.tool()
def analyze_psychiatric(
    query: str,
    user_id: str = "anonymous",
    thread_id: str = "",
) -> dict:
    """
    Analyze psychiatric or mental health symptoms using a trauma-informed, evidence-based
    framework. Returns DSM-5/ICD-11 differential assessment, biopsychosocial formulation,
    risk assessment (suicidal ideation, self-harm, harm to others), follow-up questions,
    and recommended scales/tests.

    IMPORTANT: If the result contains risk_assessment with suicidal_ideation, self_harm_risk,
    or harm_to_others rated as 'high' or 'imminent', surface the crisis resources immediately.

    Args:
        query:     Patient's description in natural language.
        user_id:   Caller's user identifier (used for memory continuity).
        thread_id: Conversation thread ID (omit to start a new thread).
    """
    tid = thread_id or str(uuid.uuid4())
    events = list(_analyzer.analyze(query, user_id, tid))
    done = next((e for e in reversed(events) if e.get("type") == "done"), {})
    return done.get("data", {})


@mcp.tool()
def get_thread_history(
    thread_id: str,
    user_id: str = "anonymous",
) -> list:
    """
    Return the full conversation history for a PSPA thread.

    Args:
        thread_id: The thread UUID to retrieve.
        user_id:   Owner of the thread.
    """
    memory = ConversationMemory(_analyzer.db_manager, user_id, thread_id)
    return memory.fetch_thread_history()


if __name__ == "__main__":
    mcp.run()
