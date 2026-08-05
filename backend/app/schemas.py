from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class TrustScoreOut(BaseModel):
    direction: Optional[str]
    confidence: float
    summary_text: Optional[str] = None
    computed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class MatchListItem(BaseModel):
    id: str
    sport: str
    home_team: str
    away_team: str
    starts_at: datetime
    trust_score_badge: Optional[TrustScoreOut] = None

    class Config:
        from_attributes = True


class SourceItemOut(BaseModel):
    platform: str
    author_handle: Optional[str]
    content_excerpt: Optional[str]
    source_url: Optional[str]
    sentiment_direction: Optional[str]

    class Config:
        from_attributes = True


class MatchDetailOut(BaseModel):
    id: str
    sport: str
    home_team: str
    away_team: str
    starts_at: datetime
    trust_score: Optional[TrustScoreOut]
    top_sources: list[SourceItemOut]
