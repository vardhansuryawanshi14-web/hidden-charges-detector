"""Request bodies (Pydantic models) for the analysis endpoints."""
import uuid
from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints


class ChatRequest(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class RerunRequest(BaseModel):
    target_variant: str = Field(min_length=1, max_length=200)


class CompareRequest(BaseModel):
    analysis_ids: list[uuid.UUID] = Field(min_length=2, max_length=2)


class CalculateRequest(BaseModel):
    amount: float | None = Field(None, gt=0, description="Outstanding balance (card) or loan amount, in rupees")
    months_late: int | None = Field(None, ge=0, le=120)
    cash_withdrawal: float | None = Field(None, gt=0, description="Cash withdrawn with the card, in rupees")
    early_closure: bool = False
