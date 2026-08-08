from datetime import datetime, date, timezone

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .database import Base, engine, get_db
from . import models, schemas
from .scoring import compute_trust_score
from .ai_advisor import ask_about_match, MatchContext

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Fabrica Prophecy API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten before production
    allow_methods=["*"],
    allow_headers=["*"],
)


def _score_for_match(db: Session, match: models.Match):
    items = db.query(models.SourceItem).filter(models.SourceItem.match_id == match.id).all()
    result = compute_trust_score(items)
    return schemas.TrustScoreOut(
        direction=result["direction"],
        confidence=result["confidence"],
        summary_text=_summarize(match, result),
        computed_at=datetime.now(timezone.utc),
    )


def _summarize(match: models.Match, result: dict) -> str:
    if result["direction"] is None:
        return "尚無足夠資訊進行分析"
    label = match.home_team if result["direction"] == "home" else match.away_team
    return f"根據 {result['source_count']} 則來源訊號，看好 {label}"


@app.get("/matches", response_model=list[schemas.MatchListItem])
def list_matches(sport: str | None = None, db: Session = Depends(get_db)):
    q = db.query(models.Match)
    if sport:
        q = q.filter(models.Match.sport == sport)
    matches = q.order_by(models.Match.starts_at).all()

    out = []
    for m in matches:
        item = schemas.MatchListItem.model_validate(m)
        item.trust_score_badge = _score_for_match(db, m)
        out.append(item)
    return out


@app.get("/matches/{match_id}", response_model=schemas.MatchDetailOut)
def get_match(match_id: str, db: Session = Depends(get_db)):
    m = db.query(models.Match).filter(models.Match.id == match_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")

    trust_score = _score_for_match(db, m)
    items = (
        db.query(models.SourceItem)
        .filter(models.SourceItem.match_id == match_id)
        .order_by(models.SourceItem.published_at.desc())
        .limit(10)
        .all()
    )
    return schemas.MatchDetailOut(
        id=m.id, sport=m.sport, home_team=m.home_team, away_team=m.away_team,
        starts_at=m.starts_at, trust_score=trust_score,
        top_sources=[schemas.SourceItemOut.model_validate(i) for i in items],
    )


@app.get("/matches/{match_id}/trust-score", response_model=schemas.TrustScoreOut)
def get_trust_score(match_id: str, db: Session = Depends(get_db)):
    m = db.query(models.Match).filter(models.Match.id == match_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")
    return _score_for_match(db, m)


class AskRequest(BaseModel):
    provider: str        # 'claude' | 'gemini' | 'openai'
    api_key: str          # user's own key — never persisted
    question: str


@app.post("/matches/{match_id}/ask")
def ask_about_match_endpoint(match_id: str, req: AskRequest, db: Session = Depends(get_db)):
    m = db.query(models.Match).filter(models.Match.id == match_id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")

    result = compute_trust_score(
        db.query(models.SourceItem).filter(models.SourceItem.match_id == match_id).all()
    )
    items = (
        db.query(models.SourceItem)
        .filter(models.SourceItem.match_id == match_id)
        .order_by(models.SourceItem.published_at.desc())
        .limit(10)
        .all()
    )

    ctx = MatchContext(
        home_team=m.home_team,
        away_team=m.away_team,
        direction=result["direction"],
        confidence=result["confidence"],
        h2h=None,  # wire up to a real head-to-head query once that table exists
        signals=[
            {
                "platform": i.platform,
                "text": i.content_excerpt,
                "direction": i.sentiment_direction,
                "credibility": float(i.source_credibility_weight or 0),
            }
            for i in items
        ],
    )

    response = ask_about_match(req.provider, req.api_key, ctx, req.question)
    if "error" in response:
        raise HTTPException(status_code=400, detail=response["error"])
    return response


@app.get("/health")
def health():
    return {"status": "ok"}
