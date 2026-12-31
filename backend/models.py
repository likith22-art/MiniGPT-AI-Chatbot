"""Pydantic schemas for request/response validation in MiniGPT."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


FeedbackType = Literal["like", "dislike"]


class AssistantCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field(default="", max_length=240)
    system_prompt: str = Field(..., min_length=1, max_length=4000)
    icon: str = Field(default="Sparkles", max_length=40)

    @field_validator("name", "system_prompt")
    @classmethod
    def strip_required(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty or whitespace only.")
        return cleaned

    @field_validator("description", "icon")
    @classmethod
    def strip_optional(cls, v: str) -> str:
        return v.strip()


class AssistantUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    description: Optional[str] = Field(default=None, max_length=240)
    system_prompt: Optional[str] = Field(default=None, min_length=1, max_length=4000)
    icon: Optional[str] = Field(default=None, max_length=40)

    @field_validator("name", "system_prompt")
    @classmethod
    def strip_if_set(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty.")
        return cleaned


class AssistantOut(BaseModel):
    id: str
    name: str
    description: str
    system_prompt: str
    icon: str
    is_builtin: bool
    created_at: str
    updated_at: str


class ConversationCreate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=120)
    assistant_id: Optional[str] = Field(default="general", max_length=64)
    custom_system_prompt: Optional[str] = Field(default=None, max_length=4000)
    model: Optional[str] = Field(default=None, max_length=100)


class ConversationUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    assistant_id: Optional[str] = Field(default=None, max_length=64)
    custom_system_prompt: Optional[str] = Field(default=None, max_length=4000)
    model: Optional[str] = Field(default=None, max_length=100)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty.")
        return cleaned


class MessageOut(BaseModel):
    id: str
    conversation_id: str
    role: Literal["user", "model"]
    content: str
    feedback: Optional[FeedbackType] = None
    model: Optional[str] = None
    error: bool = False
    stopped: bool = False
    created_at: str


class ConversationOut(BaseModel):
    id: str
    title: str
    assistant_id: str
    custom_system_prompt: str = ""
    model: Optional[str] = None
    created_at: str
    updated_at: str
    message_count: int = 0
    last_message: Optional[str] = None


class ConversationDetailOut(ConversationOut):
    messages: list[MessageOut] = Field(default_factory=list)


class FeedbackUpdate(BaseModel):
    feedback: Optional[FeedbackType] = None


class ChatStreamRequest(BaseModel):
    conversation_id: Optional[str] = Field(default=None, max_length=64)
    message: Optional[str] = Field(default=None, max_length=32000)
    assistant_id: Optional[str] = Field(default=None, max_length=64)
    model: Optional[str] = Field(default=None, max_length=100)
    custom_system_prompt: Optional[str] = Field(default=None, max_length=4000)
    regenerate: bool = False
    request_id: Optional[str] = Field(default=None, max_length=100)

    @field_validator("message")
    @classmethod
    def clean_message(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return v.strip()


class StopStreamRequest(BaseModel):
    stream_id: Optional[str] = Field(default=None, max_length=100)
    conversation_id: Optional[str] = Field(default=None, max_length=64)


class SettingsUpdate(BaseModel):
    default_assistant: Optional[str] = Field(default=None, max_length=64)
    default_model: Optional[str] = Field(default=None, max_length=100)
    language: Optional[str] = Field(default=None, max_length=40)
    custom_system_prompt: Optional[str] = Field(default=None, max_length=4000)
    response_style: Optional[Literal["balanced", "concise", "detailed"]] = None
    temperature: Optional[float] = Field(default=None, ge=0.0, le=2.0)
    user_name: Optional[str] = Field(default=None, max_length=80)
    user_email: Optional[str] = Field(default=None, max_length=120)
