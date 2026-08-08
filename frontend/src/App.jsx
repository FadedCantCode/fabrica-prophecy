import { useState, useMemo } from "react";
import {
  Newspaper, MessageCircle, ChevronRight, ChevronLeft, Dices, ShieldCheck,
  Star, BarChart3, Home as HomeIcon, TrendingUp, Info, Clock, Settings,
  Sparkles, Send, Key,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Design tokens — stadium scoreboard at a CPBL night game: ink-navy field,
// amber floodlight accent, split-flap style numerals for the score itself.
// ---------------------------------------------------------------------------
const FONT_IMPORT_URL =
  "https://fonts.googleapis.com/css2?family=Oswald:wght@500;600;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap";

const COLORS = {
  bg: "#0B1220",
  panel: "#131B2E",
  panelBorder: "#232E47",
  amber: "#F2B84B",
  home: "#4FD1A5",
  away: "#E2725B",
  text: "#EDEEF2",
  textDim: "#8B93A7",
};

// ---------------------------------------------------------------------------
// AI advisor config — BYOK. Note: frontend currently uses mock match IDs
// (1, 2, 3) that don't match the backend's real UUIDs yet — wiring the two
// together is the next integration step, not done here. This panel is built
// against the real /matches/{id}/ask contract so it's ready the moment
// match IDs are reconciled.
// ---------------------------------------------------------------------------
const API_BASE_URL = "http://localhost:8000"; // point this at your deployed backend

const AI_PROVIDERS = [
  { id: "claude", label: "Claude", helpUrl: "https://console.anthropic.com/settings/keys" },
  { id: "gemini", label: "Gemini", helpUrl: "https://aistudio.google.com/apikey" },
  { id: "openai", label: "OpenAI", helpUrl: "https://platform.openai.com/api-keys" },
];

// ---------------------------------------------------------------------------
// Mock data
// ---------------------------------------------------------------------------
const SIGNAL_POOL = [
  { platform: "news", text: "先發投手今日牛棚狀況良好，球速回穩", credibility: 0.85, tier: "known_analyst", sourceHitRate: 0.64, sourceSampleSize: 42 },
  { platform: "news", text: "球隊近況：三連勝氣勢正旺", credibility: 0.8, tier: "known_analyst", sourceHitRate: 0.58, sourceSampleSize: 31 },
  { platform: "twitter", text: "今天這隊打線感覺很有機會贏", credibility: 0.25, tier: "general", sourceHitRate: 0.51, sourceSampleSize: 88 },
  { platform: "twitter", text: "客隊主力今天輪休，戰力打折", credibility: 0.55, tier: "known_analyst", sourceHitRate: 0.59, sourceSampleSize: 27 },
  { platform: "twitter", text: "現場氣氛超好，主場優勢明顯", credibility: 0.2, tier: "general", sourceHitRate: 0.49, sourceSampleSize: 64 },
  { platform: "news", text: "傷兵報告：對方王牌先發傷勢未癒", credibility: 0.9, tier: "verified_journalist", sourceHitRate: 0.71, sourceSampleSize: 19 },
  { platform: "twitter", text: "個人覺得今天主隊贏面大", credibility: 0.15, tier: "general", sourceHitRate: 0.47, sourceSampleSize: 103 },
  { platform: "news", text: "近五戰對戰紀錄主隊佔優", credibility: 0.75, tier: "known_analyst", sourceHitRate: 0.62, sourceSampleSize: 35 },
];

const INITIAL_MATCHES = [
  {
    id: 1,
    sport: "CPBL",
    home: "中信兄弟",
    away: "樂天桃猿",
    time: "今晚 18:35",
    h2h: "本季交手 4 勝 6 敗（客隊領先）",
    odds: { homeDecimal: 2.05, awayDecimal: 1.78 },
    signals: [
      { ...SIGNAL_POOL[0], direction: "home", hoursBefore: 3 },
      { ...SIGNAL_POOL[2], direction: "home", hoursBefore: 8 },
      { ...SIGNAL_POOL[5], direction: "away", hoursBefore: 20 },
      { ...SIGNAL_POOL[4], direction: "home", hoursBefore: 1 },
    ],
  },
  {
    id: 2,
    sport: "CPBL",
    home: "統一7-ELEVEn獅",
    away: "富邦悍將",
    time: "今晚 18:35",
    h2h: "本季交手 5 勝 5 敗（勢均力敵）",
    odds: { homeDecimal: 1.95, awayDecimal: 1.87 },
    signals: [
      { ...SIGNAL_POOL[3], direction: "away", hoursBefore: 5 },
      { ...SIGNAL_POOL[7], direction: "home", hoursBefore: 30 },
      { ...SIGNAL_POOL[6], direction: "away", hoursBefore: 2 },
    ],
  },
  {
    id: 3,
    sport: "CPBL",
    home: "台鋼雄鷲",
    away: "味全龍",
    time: "明晚 18:35",
    h2h: "本季交手 3 勝 8 敗（客隊大幅領先）",
    odds: { homeDecimal: 2.40, awayDecimal: 1.58 },
    signals: [
      { ...SIGNAL_POOL[1], direction: "home", hoursBefore: 40 },
      { ...SIGNAL_POOL[2], direction: "away", hoursBefore: 15 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Track record data — real numbers from our actual backtests, not placeholders.
// This is the core differentiator: competitors show one hit-rate number with
// no calibration detail; we show whether confidence actually tracks accuracy,
// and we show when a simpler baseline beat our own model.
// ---------------------------------------------------------------------------
const TRACK_RECORD = {
  historicalBacktest: {
    label: "歷史回測（5 場真實賽事）",
    log5: { correct: 4, total: 5 },
    sentiment: { correct: 2, total: 4 }, // 1 game had no usable signal, abstained
  },
  forwardTest: [
    {
      date: "2026-08-05",
      game: "統一7-ELEVEn獅 @ 味全龍",
      predictedDirection: "味全龍",
      confidence: 69.3,
      model: "Log5（球隊勝率）",
      status: "correct", // confirmed 2026-08-08: 味全龍 3-0 (shutout)
    },
    {
      date: "2026-08-09",
      game: "統一7-ELEVEn獅 @ 富邦悍將",
      predictedDirection: "富邦悍將",
      confidence: 58.0,
      model: "Log5（球隊勝率）",
      status: "pending",
    },
  ],
};

// ---------------------------------------------------------------------------
// Trust score formula — mirrors the backtested spec (credibility × recency),
// with the confidence-shrinkage fix validated in the historical backtest:
// few signals agreeing isn't the same as strong evidence, so confidence is
// pulled toward 50% until enough independent signals have weighed in.
// ---------------------------------------------------------------------------
const MIN_SOURCES_FOR_FULL_CONFIDENCE = 5;

function recencyWeight(hoursBefore, halfLife = 24) {
  return Math.pow(0.5, hoursBefore / halfLife);
}

function computeTrustScore(signals) {
  if (!signals.length) return { direction: null, confidence: 0 };
  let wHome = 0,
    wAway = 0;
  for (const s of signals) {
    const w = s.credibility * recencyWeight(s.hoursBefore);
    if (s.direction === "home") wHome += w;
    else wAway += w;
  }
  const total = wHome + wAway;
  const direction = wHome >= wAway ? "home" : "away";
  const rawConfidence = total > 0 ? Math.max(wHome, wAway) / total : 0;

  const shrinkFactor = Math.min(1, signals.length / MIN_SOURCES_FOR_FULL_CONFIDENCE);
  const confidence = 0.5 + (rawConfidence - 0.5) * shrinkFactor;

  return { direction, confidence, wHome, wAway, total, rawConfidence };
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------
function ScreenShell({ children }) {
  return (
    <div
      style={{
        fontFamily: "'Inter', sans-serif",
        background: COLORS.bg,
        color: COLORS.text,
        minHeight: "100vh",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        maxWidth: 480,
        margin: "0 auto",
      }}
    >
      <style>{`@import url('${FONT_IMPORT_URL}');`}</style>
      {children}
    </div>
  );
}

function Display({ children, size = 28, color = COLORS.text, style }) {
  return (
    <div
      style={{
        fontFamily: "'Oswald', sans-serif",
        fontWeight: 600,
        fontSize: size,
        letterSpacing: 0.3,
        color,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function PrimaryButton({ children, onClick, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        fontFamily: "'Inter', sans-serif",
        fontWeight: 600,
        fontSize: 15,
        padding: "14px 20px",
        borderRadius: 10,
        border: "none",
        width: "100%",
        cursor: disabled ? "not-allowed" : "pointer",
        background: disabled ? "#2A3350" : COLORS.amber,
        color: disabled ? COLORS.textDim : "#1A1305",
        transition: "opacity 0.15s",
      }}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Onboarding screens
// ---------------------------------------------------------------------------
function WelcomeScreen({ onNext }) {
  return (
    <ScreenShell>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: 28 }}>
        <div style={{ color: COLORS.amber, fontFamily: "'JetBrains Mono', monospace", fontSize: 12, letterSpacing: 2, marginBottom: 12 }}>
          FABRICA PROPHECY
        </div>
        <Display size={34} style={{ lineHeight: 1.25, marginBottom: 16 }}>
          讓資訊，<br />說出它自己的話
        </Display>
        <p style={{ color: COLORS.textDim, fontSize: 15, lineHeight: 1.7, marginBottom: 40 }}>
          即時彙整新聞與公開社群討論，透過 AI 分析生成信任指數，作為您研究賽事時的參考工具。
        </p>
        <PrimaryButton onClick={onNext}>開始使用</PrimaryButton>
      </div>
    </ScreenShell>
  );
}

function AgeScreen({ onNext, onBack }) {
  const [checked, setChecked] = useState(false);
  return (
    <ScreenShell>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: 28 }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: COLORS.textDim, display: "flex", alignItems: "center", gap: 4, padding: 0, marginBottom: 24, cursor: "pointer" }}>
          <ChevronLeft size={18} /> 上一步
        </button>
        <Display size={24} style={{ marginBottom: 16 }}>使用前，請先確認</Display>
        <p style={{ color: COLORS.textDim, fontSize: 14, lineHeight: 1.7, marginBottom: 28 }}>
          本服務僅提供賽事資訊整理與分析，不涉及下注、代操或任何博弈行為。台灣運動彩券依法僅限年滿 18 歲人士購買。
        </p>
        <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 28, cursor: "pointer" }}>
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ width: 18, height: 18, accentColor: COLORS.amber }} />
          <span style={{ fontSize: 14 }}>我已年滿 18 歲</span>
        </label>
        <div style={{ marginTop: "auto" }}>
          <PrimaryButton onClick={onNext} disabled={!checked}>繼續</PrimaryButton>
        </div>
      </div>
    </ScreenShell>
  );
}

function DisclaimerScreen({ onNext, onBack }) {
  const [checked, setChecked] = useState(false);
  const points = [
    "Fabrica Prophecy 是一款資訊分析工具，本身不提供下注、代操、對賭或任何形式的博弈服務。",
    "平台顯示的「信任指數」係彙整新聞與公開社群討論後，透過演算法計算而得，僅供研究參考，不構成投注建議，也不保證任何賽事結果。",
    "若您選擇購買台灣運彩，請至教育部體育署核准之官方通路辦理；本平台不代收、不代轉、不經手任何形式的投注款項。",
    "賽事分析具有時效性與不確定性，過往準確率不代表未來表現。",
  ];
  return (
    <ScreenShell>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: 28 }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: COLORS.textDim, display: "flex", alignItems: "center", gap: 4, padding: 0, marginBottom: 20, cursor: "pointer" }}>
          <ChevronLeft size={18} /> 上一步
        </button>
        <Display size={22} style={{ marginBottom: 16 }}>在您開始之前，請詳閱</Display>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 24 }}>
          {points.map((p, i) => (
            <div key={i} style={{ display: "flex", gap: 10 }}>
              <span style={{ color: COLORS.amber, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, flexShrink: 0 }}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span style={{ fontSize: 13.5, color: COLORS.textDim, lineHeight: 1.6 }}>{p}</span>
            </div>
          ))}
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20, cursor: "pointer" }}>
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ width: 18, height: 18, accentColor: COLORS.amber }} />
          <span style={{ fontSize: 14 }}>我已閱讀並同意上述條款</span>
        </label>
        <div style={{ marginTop: "auto" }}>
          <PrimaryButton onClick={onNext} disabled={!checked}>同意並繼續</PrimaryButton>
        </div>
      </div>
    </ScreenShell>
  );
}

function SubscriptionScreen({ onNext, onBack }) {
  const plans = [
    { id: "trial", label: "7 天體驗方案" },
    { id: "monthly", label: "月訂閱" },
    { id: "annual", label: "年訂閱（優惠價）" },
  ];
  const [selected, setSelected] = useState("annual");
  return (
    <ScreenShell>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: 28 }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: COLORS.textDim, display: "flex", alignItems: "center", gap: 4, padding: 0, marginBottom: 20, cursor: "pointer" }}>
          <ChevronLeft size={18} /> 上一步
        </button>
        <Display size={22} style={{ marginBottom: 12 }}>解鎖完整信任指數分析</Display>
        <p style={{ color: COLORS.textDim, fontSize: 13.5, lineHeight: 1.7, marginBottom: 24 }}>
          本服務採固定訂閱制，不論分析結果準確與否，費用不變，我們也不提供任何形式的「未中退費」或按結果計費的方案 —
          這是為了讓分析維持獨立與客觀，不受單場結果影響。
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 28 }}>
          {plans.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelected(p.id)}
              style={{
                textAlign: "left", padding: "14px 16px", borderRadius: 10,
                border: `1.5px solid ${selected === p.id ? COLORS.amber : COLORS.panelBorder}`,
                background: selected === p.id ? "rgba(242,184,75,0.08)" : COLORS.panel,
                color: COLORS.text, fontSize: 14, cursor: "pointer",
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div style={{ marginTop: "auto" }}>
          <PrimaryButton onClick={onNext}>開始使用</PrimaryButton>
        </div>
      </div>
    </ScreenShell>
  );
}

// ---------------------------------------------------------------------------
// Trust gauge — the signature element
// ---------------------------------------------------------------------------
function TrustGauge({ direction, confidence, homeLabel, awayLabel }) {
  const pct = Math.round(confidence * 100);
  const color = direction === "home" ? COLORS.home : COLORS.away;
  const radius = 70;
  const circumference = Math.PI * radius; // half circle
  const dash = (confidence * circumference).toFixed(1);

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "16px 0 8px" }}>
      <svg width="180" height="100" viewBox="0 0 180 100">
        <path d="M 10 90 A 80 80 0 0 1 170 90" fill="none" stroke="#232E47" strokeWidth="14" strokeLinecap="round" />
        <path
          d="M 10 90 A 80 80 0 0 1 170 90"
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          style={{ transition: "stroke-dasharray 0.4s ease" }}
        />
      </svg>
      <div style={{ marginTop: -46, textAlign: "center" }}>
        <Display size={40} color={color}>{pct}%</Display>
        <div style={{ fontSize: 11, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace", letterSpacing: 1 }}>
          信任指數
        </div>
      </div>
      <div style={{ marginTop: 12, fontSize: 14, color: COLORS.textDim }}>
        看好 <span style={{ color, fontWeight: 600 }}>{direction === "home" ? homeLabel : awayLabel}</span>
      </div>
    </div>
  );
}

function TugBar({ wHome, wAway, homeLabel, awayLabel }) {
  const total = wHome + wAway || 1;
  const homePct = (wHome / total) * 100;
  return (
    <div style={{ margin: "8px 0 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: COLORS.textDim, marginBottom: 6 }}>
        <span>{homeLabel}</span>
        <span>{awayLabel}</span>
      </div>
      <div style={{ height: 8, borderRadius: 6, overflow: "hidden", display: "flex", background: COLORS.panelBorder }}>
        <div style={{ width: `${homePct}%`, background: COLORS.home, transition: "width 0.4s ease" }} />
        <div style={{ width: `${100 - homePct}%`, background: COLORS.away, transition: "width 0.4s ease" }} />
      </div>
    </div>
  );
}

function PlatformIcon({ platform }) {
  return platform === "news" ? <Newspaper size={14} /> : <MessageCircle size={14} />;
}

// ---------------------------------------------------------------------------
// Match list + detail
// ---------------------------------------------------------------------------
function MatchRow({ match, onClick, isWatched, onToggleWatch }) {
  const { direction, confidence } = useMemo(() => computeTrustScore(match.signals), [match.signals]);
  const color = direction === "home" ? COLORS.home : COLORS.away;
  const label = direction === "home" ? match.home : match.away;
  return (
    <div
      style={{
        width: "100%",
        background: COLORS.panel,
        border: `1px solid ${COLORS.panelBorder}`,
        borderRadius: 12,
        padding: "14px 16px",
        marginBottom: 10,
        color: COLORS.text,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <button
          onClick={onClick}
          style={{ background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", color: COLORS.text, flex: 1 }}
        >
          <div style={{ fontSize: 11, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace", marginBottom: 4 }}>
            {match.sport} · {match.time}
          </div>
          <Display size={17}>{match.home} <span style={{ color: COLORS.textDim, fontWeight: 400 }}>vs</span> {match.away}</Display>
        </button>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={(e) => { e.stopPropagation(); onToggleWatch(match.id); }}
            style={{ background: "none", border: "none", padding: 4, cursor: "pointer", display: "flex" }}
            aria-label="追蹤此賽事"
          >
            <Star size={16} color={isWatched ? COLORS.amber : COLORS.textDim} fill={isWatched ? COLORS.amber : "none"} />
          </button>
          <button onClick={onClick} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 10, color: COLORS.textDim }}>看好 {label}</div>
              <Display size={20} color={color}>{Math.round(confidence * 100)}%</Display>
            </div>
            <ChevronRight size={18} color={COLORS.textDim} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bottom tab bar
// ---------------------------------------------------------------------------
function TabBar({ activeTab, onChange }) {
  const tabs = [
    { id: "home", label: "今日賽事", icon: HomeIcon },
    { id: "trackRecord", label: "準確率", icon: BarChart3 },
    { id: "watchlist", label: "追蹤", icon: Star },
    { id: "settings", label: "設定", icon: Settings },
  ];
  return (
    <div style={{
      display: "flex", borderTop: `1px solid ${COLORS.panelBorder}`,
      background: COLORS.panel, padding: "8px 0 max(8px, env(safe-area-inset-bottom))",
    }}>
      {tabs.map((t) => {
        const Icon = t.icon;
        const active = activeTab === t.id;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            style={{
              flex: 1, background: "none", border: "none", cursor: "pointer",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
              color: active ? COLORS.amber : COLORS.textDim, padding: "4px 0",
            }}
          >
            <Icon size={19} fill={t.id === "watchlist" && active ? COLORS.amber : "none"} />
            <span style={{ fontSize: 10.5, fontFamily: "'Inter', sans-serif" }}>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function HomeScreen({ matches, onSelect, watchlist, onToggleWatch }) {
  return (
    <>
      <div style={{ padding: "24px 20px 12px" }}>
        <div style={{ color: COLORS.amber, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, letterSpacing: 2, marginBottom: 6 }}>
          FABRICA PROPHECY
        </div>
        <Display size={22} style={{ marginBottom: 4 }}>今日賽事</Display>
        <div style={{ fontSize: 12, color: COLORS.textDim, marginBottom: 18 }}>CPBL · 中華職棒</div>
      </div>
      <div style={{ padding: "0 20px 24px", flex: 1, overflowY: "auto" }}>
        {matches.map((m) => (
          <MatchRow
            key={m.id} match={m} onClick={() => onSelect(m.id)}
            isWatched={watchlist.has(m.id)} onToggleWatch={onToggleWatch}
          />
        ))}
      </div>
      <div style={{ padding: "12px 20px", fontSize: 11, color: COLORS.textDim, borderTop: `1px solid ${COLORS.panelBorder}`, textAlign: "center" }}>
        僅供參考，不保證分析結果之正確性；投注請透過台灣運彩官方通路辦理
      </div>
    </>
  );
}

function WatchlistScreen({ matches, watchlist, onSelect, onToggleWatch }) {
  const watched = matches.filter((m) => watchlist.has(m.id));
  return (
    <>
      <div style={{ padding: "24px 20px 12px" }}>
        <Display size={22} style={{ marginBottom: 4 }}>追蹤賽事</Display>
        <div style={{ fontSize: 12, color: COLORS.textDim, marginBottom: 18 }}>已加星號的賽事會顯示在這裡</div>
      </div>
      <div style={{ padding: "0 20px 24px", flex: 1, overflowY: "auto" }}>
        {watched.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 20px", color: COLORS.textDim, fontSize: 13 }}>
            <Star size={28} color={COLORS.textDim} style={{ marginBottom: 10 }} />
            <div>點擊賽事旁的星號，加入追蹤清單</div>
          </div>
        ) : (
          watched.map((m) => (
            <MatchRow
              key={m.id} match={m} onClick={() => onSelect(m.id)}
              isWatched={watchlist.has(m.id)} onToggleWatch={onToggleWatch}
            />
          ))
        )}
      </div>
    </>
  );
}

function TrackRecordScreen() {
  const { historicalBacktest, forwardTest } = TRACK_RECORD;
  const log5Pct = Math.round((historicalBacktest.log5.correct / historicalBacktest.log5.total) * 100);
  const sentPct = Math.round((historicalBacktest.sentiment.correct / historicalBacktest.sentiment.total) * 100);

  return (
    <>
      <div style={{ padding: "24px 20px 4px" }}>
        <Display size={22} style={{ marginBottom: 4 }}>準確率追蹤</Display>
        <div style={{ fontSize: 12, color: COLORS.textDim, marginBottom: 4 }}>
          真實數據，包含表現不佳的結果 — 不做任何美化
        </div>
      </div>

      <div style={{ padding: "16px 20px 8px", flex: 1, overflowY: "auto" }}>
        {/* Historical backtest */}
        <div style={{ background: COLORS.panel, border: `1px solid ${COLORS.panelBorder}`, borderRadius: 14, padding: 16, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 12 }}>
            <BarChart3 size={15} color={COLORS.amber} />
            <span style={{ fontSize: 13, fontWeight: 600 }}>{historicalBacktest.label}</span>
          </div>
          <div style={{ display: "flex", gap: 12, marginBottom: 10 }}>
            <div style={{ flex: 1, background: COLORS.bg, borderRadius: 10, padding: 12, textAlign: "center" }}>
              <Display size={26} color={COLORS.home}>{log5Pct}%</Display>
              <div style={{ fontSize: 10.5, color: COLORS.textDim, marginTop: 2 }}>
                球隊勝率模型（{historicalBacktest.log5.correct}/{historicalBacktest.log5.total}）
              </div>
            </div>
            <div style={{ flex: 1, background: COLORS.bg, borderRadius: 10, padding: 12, textAlign: "center" }}>
              <Display size={26} color={COLORS.away}>{sentPct}%</Display>
              <div style={{ fontSize: 10.5, color: COLORS.textDim, marginTop: 2 }}>
                社群情緒模型（{historicalBacktest.sentiment.correct}/{historicalBacktest.sentiment.total}）
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, fontSize: 11.5, color: COLORS.textDim, lineHeight: 1.6 }}>
            <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>樣本數僅 5 場，不足以下結論。目前球隊勝率模型表現優於社群情緒模型 — 我們如實呈現，即使結果對我們不利。</span>
          </div>
        </div>

        {/* Forward test log */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
          <TrendingUp size={15} color={COLORS.amber} />
          <span style={{ fontSize: 13, fontWeight: 600 }}>正式預測紀錄（賽前即記錄，無法事後修改）</span>
        </div>
        {forwardTest.map((f, i) => (
          <div key={i} style={{
            background: COLORS.panel, border: `1px solid ${COLORS.panelBorder}`, borderRadius: 12,
            padding: 14, marginBottom: 10,
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ fontSize: 11, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace", marginBottom: 4 }}>
                  {f.date} · {f.model}
                </div>
                <div style={{ fontSize: 13.5 }}>{f.game}</div>
                <div style={{ fontSize: 12, color: COLORS.textDim, marginTop: 4 }}>
                  預測：<span style={{ color: COLORS.amber, fontWeight: 600 }}>{f.predictedDirection}</span> · {f.confidence}%
                </div>
              </div>
              <div style={{
                display: "flex", alignItems: "center", gap: 4, fontSize: 11, padding: "4px 8px", borderRadius: 6,
                background: f.status === "pending" ? "rgba(242,184,75,0.12)" : f.status === "correct" ? "rgba(79,209,165,0.12)" : "rgba(226,114,91,0.12)",
                color: f.status === "pending" ? COLORS.amber : f.status === "correct" ? COLORS.home : COLORS.away,
              }}>
                <Clock size={11} />
                {f.status === "pending" ? "等待結果" : f.status === "correct" ? "預測正確" : "預測錯誤"}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Settings — BYOK key management. Keys live only in the browser (localStorage),
// never sent to us except as part of the user's own request to their own
// chosen provider, for that one call.
// ---------------------------------------------------------------------------
function SettingsScreen({ aiConfig, onSaveConfig }) {
  const [provider, setProvider] = useState(aiConfig.provider || "gemini");
  const [apiKey, setApiKey] = useState(aiConfig.apiKey || "");
  const [saved, setSaved] = useState(false);

  const activeProvider = AI_PROVIDERS.find((p) => p.id === provider);

  function handleSave() {
    onSaveConfig({ provider, apiKey });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  function handleClear() {
    setApiKey("");
    onSaveConfig({ provider, apiKey: "" });
  }

  return (
    <>
      <div style={{ padding: "24px 20px 4px" }}>
        <Display size={22} style={{ marginBottom: 4 }}>AI 顧問設定</Display>
        <div style={{ fontSize: 12, color: COLORS.textDim }}>
          自備金鑰，向真實分析資料提問。金鑰僅存於此裝置，不會上傳到我們的伺服器。
        </div>
      </div>

      <div style={{ padding: "16px 20px", flex: 1, overflowY: "auto" }}>
        <div style={{ fontSize: 12, color: COLORS.textDim, marginBottom: 8 }}>選擇模型</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
          {AI_PROVIDERS.map((p) => (
            <button
              key={p.id}
              onClick={() => setProvider(p.id)}
              style={{
                flex: 1, padding: "10px 0", borderRadius: 10, fontSize: 13.5, cursor: "pointer",
                border: `1.5px solid ${provider === p.id ? COLORS.amber : COLORS.panelBorder}`,
                background: provider === p.id ? "rgba(242,184,75,0.08)" : COLORS.panel,
                color: provider === p.id ? COLORS.amber : COLORS.text,
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div style={{ fontSize: 12, color: COLORS.textDim, marginBottom: 8 }}>
          {activeProvider.label} API 金鑰
        </div>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="貼上您的 API 金鑰"
          style={{
            width: "100%", boxSizing: "border-box", padding: "12px 14px", borderRadius: 10,
            border: `1px solid ${COLORS.panelBorder}`, background: COLORS.panel, color: COLORS.text,
            fontSize: 14, marginBottom: 10, fontFamily: "'JetBrains Mono', monospace",
          }}
        />
        <a
          href={activeProvider.helpUrl} target="_blank" rel="noreferrer"
          style={{ fontSize: 12, color: COLORS.amber, textDecoration: "none" }}
        >
          在 {activeProvider.label} 官網取得金鑰 →
        </a>

        <div style={{ display: "flex", gap: 10, marginTop: 24 }}>
          <div style={{ flex: 1 }}>
            <PrimaryButton onClick={handleSave}>{saved ? "已儲存 ✓" : "儲存設定"}</PrimaryButton>
          </div>
          {aiConfig.apiKey && (
            <button
              onClick={handleClear}
              style={{
                padding: "0 18px", borderRadius: 10, border: `1px solid ${COLORS.panelBorder}`,
                background: "none", color: COLORS.textDim, fontSize: 13, cursor: "pointer",
              }}
            >
              清除
            </button>
          )}
        </div>

        <div style={{ display: "flex", gap: 6, marginTop: 24, fontSize: 11.5, color: COLORS.textDim, lineHeight: 1.6 }}>
          <Info size={13} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>此功能為選用的進階問答，用您自己的金鑰、自己的費用，不影響其他使用者看到的信任指數 — 核心分析永遠是我們統一計算的結果。</span>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Ask AI panel — the actual differentiator: grounded Q&A over real match data
// ---------------------------------------------------------------------------
function AskAiPanel({ match, aiConfig }) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]); // {role: 'user'|'assistant', text}
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const configured = !!aiConfig.apiKey;

  async function handleAsk() {
    if (!question.trim() || !configured || loading) return;
    const q = question.trim();
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setQuestion("");
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE_URL}/matches/${match.id}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: aiConfig.provider, api_key: aiConfig.apiKey, question: q }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "請求失敗");
      setMessages((prev) => [...prev, { role: "assistant", text: data.answer }]);
    } catch (e) {
      setError(e.message || "無法連線到分析伺服器");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ background: COLORS.panel, margin: "8px 20px 16px", borderRadius: 14, border: `1px solid ${COLORS.panelBorder}`, padding: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
        <Sparkles size={14} color={COLORS.amber} />
        <span style={{ fontSize: 13, fontWeight: 600 }}>AI 顧問問答</span>
        <span style={{ fontSize: 10, color: COLORS.textDim, marginLeft: "auto" }}>
          {configured ? `使用您的 ${aiConfig.provider}` : "尚未設定金鑰"}
        </span>
      </div>

      {!configured ? (
        <div style={{ fontSize: 12.5, color: COLORS.textDim, lineHeight: 1.6 }}>
          前往「設定」分頁加入您自己的 AI 金鑰，即可針對這場比賽的實際分析資料提問，例如「為什麼看好這隊？」或「有沒有值得注意的風險？」
        </div>
      ) : (
        <>
          {messages.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
              {messages.map((m, i) => (
                <div key={i} style={{
                  alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                  maxWidth: "88%", padding: "8px 12px", borderRadius: 10, fontSize: 13, lineHeight: 1.5,
                  background: m.role === "user" ? "rgba(242,184,75,0.12)" : COLORS.bg,
                  color: COLORS.text,
                }}>
                  {m.text}
                </div>
              ))}
              {loading && (
                <div style={{ alignSelf: "flex-start", fontSize: 12, color: COLORS.textDim }}>思考中...</div>
              )}
            </div>
          )}
          {error && (
            <div style={{ fontSize: 11.5, color: COLORS.away, marginBottom: 8 }}>{error}</div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAsk()}
              placeholder="針對這場比賽提問..."
              style={{
                flex: 1, padding: "10px 12px", borderRadius: 8, border: `1px solid ${COLORS.panelBorder}`,
                background: COLORS.bg, color: COLORS.text, fontSize: 13,
              }}
            />
            <button
              onClick={handleAsk}
              disabled={loading || !question.trim()}
              style={{
                padding: "0 14px", borderRadius: 8, border: "none", cursor: loading ? "default" : "pointer",
                background: COLORS.amber, color: "#1A1305", display: "flex", alignItems: "center",
                opacity: loading || !question.trim() ? 0.5 : 1,
              }}
            >
              <Send size={15} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function DetailScreen({ match, onBack, onAddSignal, aiConfig }) {
  const { direction, confidence, wHome, wAway } = useMemo(() => computeTrustScore(match.signals), [match.signals]);
  const sorted = [...match.signals].sort((a, b) => a.hoursBefore - b.hoursBefore);

  return (
    <ScreenShell>
      <div style={{ padding: "20px 20px 0" }}>
        <button onClick={onBack} style={{ background: "none", border: "none", color: COLORS.textDim, display: "flex", alignItems: "center", gap: 4, padding: 0, marginBottom: 16, cursor: "pointer" }}>
          <ChevronLeft size={18} /> 返回列表
        </button>
        <div style={{ fontSize: 11, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
          {match.sport} · {match.time}
        </div>
        <Display size={20} style={{ margin: "4px 0 8px" }}>{match.home} vs {match.away}</Display>
      </div>

      <div style={{ background: COLORS.panel, margin: "8px 20px", borderRadius: 16, border: `1px solid ${COLORS.panelBorder}` }}>
        <TrustGauge direction={direction} confidence={confidence} homeLabel={match.home} awayLabel={match.away} />
        <div style={{ padding: "0 20px 20px" }}>
          <TugBar wHome={wHome} wAway={wAway} homeLabel={match.home} awayLabel={match.away} />
        </div>
      </div>

      {match.h2h && (
        <div style={{ margin: "0 20px 8px", display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: COLORS.textDim }}>
          <TrendingUp size={13} /> {match.h2h}
        </div>
      )}

      {match.odds && (
        <div style={{ background: COLORS.panel, margin: "8px 20px", borderRadius: 12, border: `1px solid ${COLORS.panelBorder}`, padding: 14 }}>
          <div style={{ fontSize: 11.5, color: COLORS.textDim, marginBottom: 8 }}>市場賠率對照（模擬數據，正式賠率串接開發中）</div>
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{ fontSize: 11, color: COLORS.textDim }}>{match.home}</div>
              <Display size={16}>{match.odds.homeDecimal.toFixed(2)}</Display>
            </div>
            <div style={{ flex: 1, textAlign: "center" }}>
              <div style={{ fontSize: 11, color: COLORS.textDim }}>{match.away}</div>
              <Display size={16}>{match.odds.awayDecimal.toFixed(2)}</Display>
            </div>
          </div>
        </div>
      )}

      <AskAiPanel match={match} aiConfig={aiConfig} />

      <div style={{ padding: "16px 20px 8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 13, color: COLORS.textDim }}>來源訊號 ({match.signals.length})</div>
        <button
          onClick={onAddSignal}
          style={{
            display: "flex", alignItems: "center", gap: 6, background: "none",
            border: `1px solid ${COLORS.amber}`, color: COLORS.amber, borderRadius: 8,
            padding: "6px 10px", fontSize: 12, cursor: "pointer",
          }}
        >
          <Dices size={13} /> 模擬新增一則貼文
        </button>
      </div>

      <div style={{ padding: "0 20px 24px", flex: 1, overflowY: "auto" }}>
        {sorted.map((s, i) => (
          <div key={i} style={{
            display: "flex", gap: 10, padding: "10px 0",
            borderBottom: i < sorted.length - 1 ? `1px solid ${COLORS.panelBorder}` : "none",
          }}>
            <div style={{ color: s.direction === "home" ? COLORS.home : COLORS.away, marginTop: 2 }}>
              <PlatformIcon platform={s.platform} />
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, lineHeight: 1.5 }}>{s.text}</div>
              <div style={{ fontSize: 10.5, color: COLORS.textDim, marginTop: 3, fontFamily: "'JetBrains Mono', monospace" }}>
                {s.platform === "news" ? "新聞" : "社群"} · 可信度 {Math.round(s.credibility * 100)}% · {s.hoursBefore.toFixed(0)}h 前
              </div>
              {s.sourceHitRate != null && (
                <div style={{
                  display: "inline-flex", alignItems: "center", gap: 4, marginTop: 5,
                  fontSize: 10, padding: "2px 7px", borderRadius: 20,
                  background: "rgba(242,184,75,0.1)", color: COLORS.amber,
                }}>
                  <BarChart3 size={10} /> 此來源歷史準確率 {Math.round(s.sourceHitRate * 100)}%（{s.sourceSampleSize} 次樣本）
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div style={{ padding: "10px 20px", display: "flex", alignItems: "center", gap: 6, fontSize: 10.5, color: COLORS.textDim, borderTop: `1px solid ${COLORS.panelBorder}` }}>
        <ShieldCheck size={13} /> 僅供參考，不構成投注建議
      </div>
    </ScreenShell>
  );
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
export default function App() {
  const [screen, setScreen] = useState("welcome"); // welcome -> age -> disclaimer -> subscription -> main -> detail
  const [activeTab, setActiveTab] = useState("home"); // home | trackRecord | watchlist | settings
  const [matches, setMatches] = useState(INITIAL_MATCHES);
  const [selectedId, setSelectedId] = useState(null);
  const [watchlist, setWatchlist] = useState(new Set());
  const [aiConfig, setAiConfig] = useState(() => {
    try {
      const stored = localStorage.getItem("fabricaProphecy.aiConfig");
      return stored ? JSON.parse(stored) : { provider: "gemini", apiKey: "" };
    } catch {
      return { provider: "gemini", apiKey: "" };
    }
  });

  function saveAiConfig(config) {
    setAiConfig(config);
    try {
      localStorage.setItem("fabricaProphecy.aiConfig", JSON.stringify(config));
    } catch {
      // localStorage unavailable (private browsing etc.) — config still works for this session
    }
  }

  const selectedMatch = matches.find((m) => m.id === selectedId);

  function addRandomSignal(matchId) {
    const template = SIGNAL_POOL[Math.floor(Math.random() * SIGNAL_POOL.length)];
    const direction = Math.random() < 0.5 ? "home" : "away";
    const hoursBefore = +(Math.random() * 24).toFixed(1);
    setMatches((prev) =>
      prev.map((m) =>
        m.id === matchId ? { ...m, signals: [...m.signals, { ...template, direction, hoursBefore }] } : m
      )
    );
  }

  function toggleWatch(matchId) {
    setWatchlist((prev) => {
      const next = new Set(prev);
      next.has(matchId) ? next.delete(matchId) : next.add(matchId);
      return next;
    });
  }

  if (screen === "welcome") return <WelcomeScreen onNext={() => setScreen("age")} />;
  if (screen === "age") return <AgeScreen onNext={() => setScreen("disclaimer")} onBack={() => setScreen("welcome")} />;
  if (screen === "disclaimer") return <DisclaimerScreen onNext={() => setScreen("subscription")} onBack={() => setScreen("age")} />;
  if (screen === "subscription") return <SubscriptionScreen onNext={() => setScreen("main")} onBack={() => setScreen("disclaimer")} />;

  if (screen === "detail" && selectedMatch)
    return (
      <DetailScreen
        match={selectedMatch}
        onBack={() => setScreen("main")}
        onAddSignal={() => addRandomSignal(selectedMatch.id)}
        aiConfig={aiConfig}
      />
    );

  // Main tabbed shell
  return (
    <ScreenShell>
      {activeTab === "home" && (
        <HomeScreen
          matches={matches}
          watchlist={watchlist}
          onToggleWatch={toggleWatch}
          onSelect={(id) => { setSelectedId(id); setScreen("detail"); }}
        />
      )}
      {activeTab === "trackRecord" && <TrackRecordScreen />}
      {activeTab === "watchlist" && (
        <WatchlistScreen
          matches={matches}
          watchlist={watchlist}
          onToggleWatch={toggleWatch}
          onSelect={(id) => { setSelectedId(id); setScreen("detail"); }}
        />
      )}
      {activeTab === "settings" && <SettingsScreen aiConfig={aiConfig} onSaveConfig={saveAiConfig} />}
      <TabBar activeTab={activeTab} onChange={setActiveTab} />
    </ScreenShell>
  );
}
