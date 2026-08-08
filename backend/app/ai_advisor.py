"""
Provider-agnostic "ask AI about this match" service.

Design principle: the user's API key is NEVER stored server-side. It's passed
in per-request from the client (where the user entered it, stored only in
their own browser) and used for that single call only. This is what makes
BYOK actually mean "your key, your data, your cost" instead of us quietly
holding a credential we don't need to.

The differentiator versus generic "chat with AI" is the context we inject:
the actual trust score, the actual signals, and their actual credibility
weights from OUR pipeline — not the model's untethered opinion. Competitors
give a static pick with no way to interrogate it; this lets a user ask
"why" and get an answer grounded in real data we already computed.
"""

from dataclasses import dataclass


@dataclass
class MatchContext:
    home_team: str
    away_team: str
    direction: str | None       # 'home' | 'away' | None
    confidence: float           # 0.0-1.0
    h2h: str | None
    signals: list                # list of dicts: {platform, text, direction, credibility}


def build_context_prompt(ctx: MatchContext, question: str) -> str:
    direction_label = None
    if ctx.direction == "home":
        direction_label = ctx.home_team
    elif ctx.direction == "away":
        direction_label = ctx.away_team

    signal_lines = "\n".join(
        f"- [{s['platform']}] 傾向：{s['direction']} (可信度 {s['credibility']:.0%})：{s['text']}"
        for s in ctx.signals
    ) or "（目前沒有足夠的來源訊號）"

    return f"""你是 Fabrica Prophecy 的分析助手。以下是系統對這場比賽的實際分析結果，
請完全根據這些資料回答使用者的問題，不要編造未提供的數據或假裝知道比分等未發生的事實。
如果使用者問的問題資料中沒有依據，請誠實說明資料不足，而不是猜測。

比賽：{ctx.home_team}（主場）vs {ctx.away_team}（客場）
系統信任指數：{f'{ctx.confidence:.0%} 看好 {direction_label}' if direction_label else '資料不足，無法判斷'}
對戰紀錄：{ctx.h2h or '無資料'}

來源訊號：
{signal_lines}

使用者問題：{question}

請用簡潔、口語化的繁體中文回答，2-4 句話即可，除非使用者要求更詳細的說明。"""


def ask_claude(api_key: str, prompt: str) -> str:
    import anthropic
    client = anthropic.Anthropic(api_key=api_key)
    response = client.messages.create(
        model="claude-sonnet-5",  # user's own key/cost — fine to default to a stronger model here
        max_tokens=500,
        messages=[{"role": "user", "content": prompt}],
    )
    return response.content[0].text


def ask_gemini(api_key: str, prompt: str) -> str:
    from google import genai
    client = genai.Client(api_key=api_key)
    response = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
    return response.text


def ask_openai(api_key: str, prompt: str) -> str:
    from openai import OpenAI
    client = OpenAI(api_key=api_key)
    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": prompt}],
        max_tokens=500,
    )
    return response.choices[0].message.content


PROVIDERS = {
    "claude": ask_claude,
    "gemini": ask_gemini,
    "openai": ask_openai,
}


def ask_about_match(provider: str, api_key: str, ctx: MatchContext, question: str) -> dict:
    if provider not in PROVIDERS:
        return {"error": f"Unknown provider '{provider}'. Supported: {list(PROVIDERS.keys())}"}
    if not api_key:
        return {"error": "No API key provided."}

    prompt = build_context_prompt(ctx, question)
    try:
        answer = PROVIDERS[provider](api_key, prompt)
        return {"answer": answer, "provider": provider}
    except Exception as e:
        # Common cases worth surfacing clearly to the user rather than a raw stack trace:
        # invalid key, expired key, rate limit, insufficient credits.
        return {"error": f"{provider} 請求失敗：{str(e)}"}
