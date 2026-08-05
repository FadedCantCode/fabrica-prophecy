import { useState, useMemo } from "react";
import { Newspaper, MessageCircle, ChevronRight, ChevronLeft, Dices, ShieldCheck } from "lucide-react";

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
// Mock data
// ---------------------------------------------------------------------------
const SIGNAL_POOL = [
  { platform: "news", text: "先發投手今日牛棚狀況良好，球速回穩", credibility: 0.85, tier: "known_analyst" },
  { platform: "news", text: "球隊近況：三連勝氣勢正旺", credibility: 0.8, tier: "known_analyst" },
  { platform: "twitter", text: "今天這隊打線感覺很有機會贏", credibility: 0.25, tier: "general" },
  { platform: "twitter", text: "客隊主力今天輪休，戰力打折", credibility: 0.55, tier: "known_analyst" },
  { platform: "twitter", text: "現場氣氛超好，主場優勢明顯", credibility: 0.2, tier: "general" },
  { platform: "news", text: "傷兵報告：對方王牌先發傷勢未癒", credibility: 0.9, tier: "verified_journalist" },
  { platform: "twitter", text: "個人覺得今天主隊贏面大", credibility: 0.15, tier: "general" },
  { platform: "news", text: "近五戰對戰紀錄主隊佔優", credibility: 0.75, tier: "known_analyst" },
];

const INITIAL_MATCHES = [
  {
    id: 1,
    sport: "CPBL",
    home: "中信兄弟",
    away: "樂天桃猿",
    time: "今晚 18:35",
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
    signals: [
      { ...SIGNAL_POOL[1], direction: "home", hoursBefore: 40 },
      { ...SIGNAL_POOL[2], direction: "away", hoursBefore: 15 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Trust score formula — mirrors the backtested spec (credibility × recency)
// ---------------------------------------------------------------------------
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
  const confidence = total > 0 ? Math.max(wHome, wAway) / total : 0;
  return { direction, confidence, wHome, wAway, total };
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
function MatchRow({ match, onClick }) {
  const { direction, confidence } = useMemo(() => computeTrustScore(match.signals), [match.signals]);
  const color = direction === "home" ? COLORS.home : COLORS.away;
  const label = direction === "home" ? match.home : match.away;
  return (
    <button
      onClick={onClick}
      style={{
        width: "100%",
        textAlign: "left",
        background: COLORS.panel,
        border: `1px solid ${COLORS.panelBorder}`,
        borderRadius: 12,
        padding: "14px 16px",
        marginBottom: 10,
        cursor: "pointer",
        color: COLORS.text,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 11, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace", marginBottom: 4 }}>
            {match.sport} · {match.time}
          </div>
          <Display size={17}>{match.home} <span style={{ color: COLORS.textDim, fontWeight: 400 }}>vs</span> {match.away}</Display>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 10, color: COLORS.textDim }}>看好 {label}</div>
            <Display size={20} color={color}>{Math.round(confidence * 100)}%</Display>
          </div>
          <ChevronRight size={18} color={COLORS.textDim} />
        </div>
      </div>
    </button>
  );
}

function HomeScreen({ matches, onSelect }) {
  return (
    <ScreenShell>
      <div style={{ padding: "24px 20px 12px" }}>
        <div style={{ color: COLORS.amber, fontFamily: "'JetBrains Mono', monospace", fontSize: 11, letterSpacing: 2, marginBottom: 6 }}>
          FABRICA PROPHECY
        </div>
        <Display size={22} style={{ marginBottom: 4 }}>今日賽事</Display>
        <div style={{ fontSize: 12, color: COLORS.textDim, marginBottom: 18 }}>CPBL · 中華職棒</div>
      </div>
      <div style={{ padding: "0 20px 24px", flex: 1 }}>
        {matches.map((m) => (
          <MatchRow key={m.id} match={m} onClick={() => onSelect(m.id)} />
        ))}
      </div>
      <div style={{ padding: "12px 20px", fontSize: 11, color: COLORS.textDim, borderTop: `1px solid ${COLORS.panelBorder}`, textAlign: "center" }}>
        僅供參考，不保證分析結果之正確性；投注請透過台灣運彩官方通路辦理
      </div>
    </ScreenShell>
  );
}

function DetailScreen({ match, onBack, onAddSignal }) {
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
  const [screen, setScreen] = useState("welcome"); // welcome -> age -> disclaimer -> subscription -> home -> detail
  const [matches, setMatches] = useState(INITIAL_MATCHES);
  const [selectedId, setSelectedId] = useState(null);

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

  if (screen === "welcome") return <WelcomeScreen onNext={() => setScreen("age")} />;
  if (screen === "age") return <AgeScreen onNext={() => setScreen("disclaimer")} onBack={() => setScreen("welcome")} />;
  if (screen === "disclaimer") return <DisclaimerScreen onNext={() => setScreen("subscription")} onBack={() => setScreen("age")} />;
  if (screen === "subscription") return <SubscriptionScreen onNext={() => setScreen("home")} onBack={() => setScreen("disclaimer")} />;
  if (screen === "detail" && selectedMatch)
    return (
      <DetailScreen
        match={selectedMatch}
        onBack={() => setScreen("home")}
        onAddSignal={() => addRandomSignal(selectedMatch.id)}
      />
    );

  return (
    <HomeScreen
      matches={matches}
      onSelect={(id) => {
        setSelectedId(id);
        setScreen("detail");
      }}
    />
  );
}
