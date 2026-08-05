import uuid
from datetime import datetime

from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Integer, Numeric
from sqlalchemy.orm import relationship

from .database import Base


def gen_uuid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True, default=gen_uuid)
    email = Column(String, unique=True, nullable=False)
    age_verified = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    subscriptions = relationship("Subscription", back_populates="user")


class Subscription(Base):
    __tablename__ = "subscriptions"
    id = Column(String, primary_key=True, default=gen_uuid)
    user_id = Column(String, ForeignKey("users.id"))
    plan = Column(String)   # 'trial' | 'monthly' | 'annual'
    status = Column(String)  # 'active' | 'expired' | 'canceled'
    started_at = Column(DateTime)
    expires_at = Column(DateTime)

    user = relationship("User", back_populates="subscriptions")


class Match(Base):
    __tablename__ = "matches"
    id = Column(String, primary_key=True, default=gen_uuid)
    sport = Column(String, nullable=False)
    home_team = Column(String, nullable=False)
    away_team = Column(String, nullable=False)
    starts_at = Column(DateTime, nullable=False)
    status = Column(String, default="upcoming")  # upcoming | live | completed
    created_at = Column(DateTime, default=datetime.utcnow)

    source_items = relationship("SourceItem", back_populates="match")
    trust_scores = relationship("TrustScore", back_populates="match")


class SourceCredibility(Base):
    __tablename__ = "source_credibility"
    id = Column(String, primary_key=True, default=gen_uuid)
    platform = Column(String, nullable=False)
    author_handle = Column(String, nullable=False)
    tier = Column(String)  # verified_journalist | known_analyst | general
    historical_hit_rate = Column(Numeric)
    sample_size = Column(Integer, default=0)
    last_updated = Column(DateTime, default=datetime.utcnow)


class SourceItem(Base):
    __tablename__ = "source_items"
    id = Column(String, primary_key=True, default=gen_uuid)
    match_id = Column(String, ForeignKey("matches.id"))
    platform = Column(String)  # news | twitter | instagram | threads | dcard
    source_url = Column(String)
    author_handle = Column(String)
    content_excerpt = Column(String)  # short excerpt only — never full reproduction
    published_at = Column(DateTime)
    ingested_at = Column(DateTime, default=datetime.utcnow)
    sentiment_direction = Column(String)  # home | away | over | under | neutral
    sentiment_strength = Column(Numeric)
    source_credibility_weight = Column(Numeric)  # snapshotted at ingest time

    match = relationship("Match", back_populates="source_items")


class TrustScore(Base):
    __tablename__ = "trust_scores"
    id = Column(String, primary_key=True, default=gen_uuid)
    match_id = Column(String, ForeignKey("matches.id"))
    direction = Column(String)
    confidence = Column(Numeric)
    source_count = Column(Integer)
    summary_text = Column(String)
    computed_at = Column(DateTime, default=datetime.utcnow)

    match = relationship("Match", back_populates="trust_scores")


class Outcome(Base):
    __tablename__ = "outcomes"
    match_id = Column(String, ForeignKey("matches.id"), primary_key=True)
    actual_result = Column(String)
    recorded_at = Column(DateTime, default=datetime.utcnow)
