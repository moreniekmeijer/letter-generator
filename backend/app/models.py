from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class CreateSessionRequest(BaseModel):
    goal: str = Field(min_length=3, max_length=500)


class SessionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    session_id: str = Field(alias="sessionId")
    question: str
    memory_summary: str = Field(alias="memorySummary")


class AnswerRequest(BaseModel):
    answer: str = Field(min_length=1, max_length=2500)


class AnswerResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ready_to_generate: bool = Field(alias="readyToGenerate")
    question: Optional[str] = None
    memory_summary: str = Field(alias="memorySummary")


class ChatTurn(BaseModel):
    question: str
    answer: str


class SessionDebugResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    session_id: str = Field(alias="sessionId")
    goal: str
    turns: List[ChatTurn]
    memory_summary: str = Field(alias="memorySummary")
    asked_intents: List[str]
    ready_to_generate: bool = Field(alias="readyToGenerate")
