"""Request bodies (Pydantic models) for the API."""
import uuid
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from backend.settings import Pages, Provider, UploadMb


class UserUpdateRequest(BaseModel):
    role: Literal["user", "admin"] | None = None
    is_blocked: bool | None = None

    @model_validator(mode="after")
    def something_to_change(self):
        if self.role is None and self.is_blocked is None:
            raise ValueError("send role and/or is_blocked")
        return self


class CorrectionRequest(BaseModel):
    corrected_value: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class SettingsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")   # a misspelled setting is an error, not silently ignored
    active_llm: Provider | None = None
    max_upload_mb: UploadMb | None = None
    max_pages: Pages | None = None
    maintenance_mode: bool | None = None


Question = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class ChatRequest(BaseModel):
    question: Question


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(max_length=4000)]


class GeneralChatRequest(BaseModel):
    """A general question for the FeeLens Assistant. history = the conversation so far (kept by the browser)."""
    question: Question
    history: list[ChatTurn] = Field(default_factory=list, max_length=40)


class RerunRequest(BaseModel):
    target_variant: str = Field(min_length=1, max_length=200)


class CompareRequest(BaseModel):
    analysis_ids: list[uuid.UUID] = Field(min_length=2, max_length=2)


class CalculateRequest(BaseModel):
    amount: float | None = Field(None, gt=0, description="Outstanding balance (card) or loan amount, in rupees")
    months_late: int | None = Field(None, ge=0, le=120)
    cash_withdrawal: float | None = Field(None, gt=0, description="Cash withdrawn with the card, in rupees")
    early_closure: bool = False
