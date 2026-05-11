import re
from dataclasses import dataclass
from typing import List

from app.session_store import SessionState


@dataclass(frozen=True)
class AgentQuestion:
    question: str
    intent: str


FALLBACK_QUESTIONS: List[AgentQuestion] = [
    AgentQuestion("Who should receive this letter?", "recipient"),
    AgentQuestion("What outcome do you want from the letter?", "desired-outcome"),
    AgentQuestion("What key facts must the letter include?", "key-facts"),
    AgentQuestion("What tone should the letter use?", "tone"),
    AgentQuestion("Are there any details the letter should avoid?", "constraints"),
]


def normalize_intent(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")

    return normalized or "general"


def choose_fallback_question(asked_intents: List[str]) -> AgentQuestion:
    for question in FALLBACK_QUESTIONS:
        if question.intent not in asked_intents:
            return question

    return AgentQuestion(
        "Is there anything else important before I write it?",
        "final-check",
    )


def build_next_question_prompt(session: SessionState) -> str:
    avoided_intents = ", ".join(session.asked_intents) or "none"

    return (
        "You are interviewing a user to write a strong letter. "
        "Ask exactly one short question. Do not repeat these intents: "
        f"{avoided_intents}.\n\n"
        f"Goal:\n{session.goal}\n\nMemory:\n{session.memory_summary}"
    )


def build_memory_prompt(session: SessionState, question: str, answer: str) -> str:
    return (
        "Update this memory summary using the new answer. Keep it concise and factual.\n\n"
        f"Current summary:\n{session.memory_summary}\n\n"
        f"Question:\n{question}\n\nAnswer:\n{answer}"
    )


def build_completion_prompt(session: SessionState) -> str:
    return (
        "Decide if there is enough information to write a useful letter. "
        "Return only yes or no.\n\n"
        f"Goal:\n{session.goal}\n\nMemory:\n{session.memory_summary}\n\n"
        f"Answered questions: {len(session.turns)}"
    )


def build_letter_prompt(session: SessionState, is_retry: bool = False) -> str:
    retry_instruction = (
        "Write an alternate version with different wording and structure. "
        "Preserve the same facts and intent.\n\n"
        if is_retry
        else ""
    )

    return (
        "Write a complete letter. Return only the letter text. "
        "Use only the provided facts and reasonable style defaults.\n\n"
        f"{retry_instruction}Goal:\n{session.goal}\n\nMemory:\n{session.memory_summary}"
    )
