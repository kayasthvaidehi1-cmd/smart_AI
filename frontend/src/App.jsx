import { useState, useEffect } from "react";
import "./App.css";

const API = "http://127.0.0.1:8000/api";

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("smartai_user");
    return saved ? JSON.parse(saved) : null;
  });

  const [isRegister, setIsRegister] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState("chat");
  const [loading, setLoading] = useState(false);

  // Separate prompt & conversation thread per AI tab
  const [tabPrompts, setTabPrompts] = useState({ chat: "", summary: "", content: "" });
  const [tabThreads, setTabThreads] = useState({ chat: [], summary: [], content: [] });
  const [recommendation, setRecommendation] = useState("");

  // Tasks
  const [tasks, setTasks] = useState([]);
  const [newTask, setNewTask] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [priorityAdvice, setPriorityAdvice] = useState("");

  // Doc Q&A
  const [file, setFile] = useState(null);
  const [docQuestion, setDocQuestion] = useState("");
  const [docAnswer, setDocAnswer] = useState("");

  // History & Prompts
  const [history, setHistory] = useState([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState(null);
  const [prompts, setPrompts] = useState([]);

  useEffect(() => {
    if (user) {
      fetchTasks();
      fetchHistory();
      fetchPrompts();
    }
  }, [user]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError("");
    const endpoint = isRegister ? "register" : "login";
    const res = await fetch(`${API}/${endpoint}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (res.ok) {
      const u = { user_id: data.user_id, username: data.username };
      localStorage.setItem("smartai_user", JSON.stringify(u));
      setUser(u);
    } else {
      setAuthError(data.error || "Invalid credentials");
    }
  };

  const logout = () => {
    localStorage.removeItem("smartai_user");
    setUser(null);
  };

  const fetchTasks = async () => {
    const res = await fetch(`${API}/tasks/${user.user_id}/`);
    setTasks(await res.json());
  };

  const fetchHistory = async () => {
    const res = await fetch(`${API}/history/${user.user_id}/`);
    setHistory(await res.json());
  };

  const fetchPrompts = async () => {
    const res = await fetch(`${API}/prompts/`);
    setPrompts(await res.json());
  };

  const callAI = async (feature_type, tabKey = null, overridePrompt = null) => {
    const textToSend = overridePrompt !== null ? overridePrompt : tabKey ? tabPrompts[tabKey] : "";
    if (tabKey && !textToSend.trim()) return;

    setLoading(true);
    if (tabKey) {
      setTabThreads((prev) => ({
        ...prev,
        [tabKey]: [...prev[tabKey], { role: "user", text: textToSend }],
      }));
      setTabPrompts((prev) => ({ ...prev, [tabKey]: "" }));
    }

    const res = await fetch(`${API}/ai-ask/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: user.user_id,
        feature_type,
        prompt: textToSend,
      }),
    });
    const data = await res.json();
    setLoading(false);

    const reply = data.response || data.error || "No response.";
    if (feature_type === "Recommend") {
      setRecommendation(reply);
    } else if (tabKey) {
      setTabThreads((prev) => ({
        ...prev,
        [tabKey]: [...prev[tabKey], { role: "ai", text: reply }],
      }));
    }
    fetchHistory();
  };

  const addTask = async (e) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    await fetch(`${API}/tasks/${user.user_id}/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTask, priority }),
    });
    setNewTask("");
    fetchTasks();
  };

  const toggleTask = async (t) => {
    await fetch(`${API}/task/${t.id}/`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_completed: !t.is_completed }),
    });
    fetchTasks();
  };

  const deleteTask = async (id) => {
    await fetch(`${API}/task/${id}/`, { method: "DELETE" });
    fetchTasks();
  };

  const deleteHistory = async (e, id) => {
    e.stopPropagation(); // click karva thi chat open na thay
    await fetch(`${API}/history/delete/${id}/`, { method: "DELETE" });
    fetchHistory();
  };

  const prioritizeTasks = async () => {
    setLoading(true);
    const res = await fetch(`${API}/tasks/prioritize/${user.user_id}/`, { method: "POST" });
    const data = await res.json();
    setPriorityAdvice(data.response || data.error);
    setLoading(false);
  };

  const handleDocQA = async (e) => {
    e.preventDefault();
    if (!file) return alert("Please upload a PDF or TXT file first!");
    setLoading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("question", docQuestion || "Summarize this document");
    formData.append("user_id", user.user_id);

    const res = await fetch(`${API}/doc-qa/`, { method: "POST", body: formData });
    const data = await res.json();
    setDocAnswer(data.response || data.error);
    setLoading(false);
    fetchHistory();
  };

  if (!user) {
    return (
      <div className="auth-page">
        <div className="auth-box">
          <div className="brand-spark">✦</div>
          <h1>SmartAI</h1>
          <p>Your personal AI workspace</p>
          <form onSubmit={handleAuth}>
            <input
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {authError && <div className="auth-error">{authError}</div>}
            <button type="submit">{isRegister ? "Create Account" : "Continue"}</button>
          </form>
          <span className="auth-toggle" onClick={() => setIsRegister(!isRegister)}>
            {isRegister ? "Already have an account? Sign in" : "New here? Create an account"}
          </span>
        </div>
      </div>
    );
  }

  const pendingCount = tasks.filter((t) => !t.is_completed).length;
  const isAITab = tab === "chat" || tab === "summary" || tab === "content";
  const featureMap = { chat: "Chat", summary: "Summary", content: "Content" };

  return (
    <div className="ai-shell">
      {/* LEFT SIDEBAR */}
      <aside className="ai-sidebar">
        <div className="sidebar-brand">
          <span className="spark-icon">✦</span>
          <span>SmartAI</span>
        </div>

        <nav className="sidebar-nav">
          <button className={tab === "chat" ? "active" : ""} onClick={() => setTab("chat")}>💬 AI Chat</button>
          <button className={tab === "summary" ? "active" : ""} onClick={() => setTab("summary")}>📝 Summarizer</button>
          <button className={tab === "content" ? "active" : ""} onClick={() => setTab("content")}>✨ Content Gen</button>
          <button className={tab === "docqa" ? "active" : ""} onClick={() => setTab("docqa")}>📄 Document Q&A</button>
          <div className="nav-divider" />
          <button className={tab === "dashboard" ? "active" : ""} onClick={() => setTab("dashboard")}>📊 Dashboard</button>
          <button className={tab === "tasks" ? "active" : ""} onClick={() => setTab("tasks")}>✅ Smart Tasks</button>
          <button className={tab === "prompts" ? "active" : ""} onClick={() => setTab("prompts")}>📚 Prompt Library</button>
          <button className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}>🕒 History</button>
        </nav>

        <div className="sidebar-footer">
          <div className="user-pill">
            <div className="avatar">{user.username[0].toUpperCase()}</div>
            <span>{user.username}</span>
          </div>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              className="signout-btn"
              style={{ flex: 1 }}
              onClick={() => {
                setIsRegister(true);
                logout();
              }}
            >
              + Add Account
            </button>
            <button
              className="signout-btn"
              style={{ flex: 1, color: "#f28b82" }}
              onClick={() => {
                setIsRegister(false);
                logout();
              }}
            >
              Logout
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN WORKSPACE */}
      <main className="ai-main">
        {/* AI CHAT / SUMMARIZER / CONTENT GEN */}
        {isAITab && (
          <div className="chat-workspace">
            <div className="chat-scroll">
              {tabThreads[tab].length === 0 ? (
                <div className="empty-hero">
                  <div className="hero-spark">✦</div>
                  <h1>
                    {tab === "chat" && `Hello, ${user.username}`}
                    {tab === "summary" && "AI Text Summarizer"}
                    {tab === "content" && "Content & Idea Studio"}
                  </h1>
                  <p>
                    {tab === "chat" && "Ask anything — code, study plans, emails, or quick answers."}
                    {tab === "summary" && "Paste any long paragraph or notes below for a crisp summary."}
                    {tab === "content" && "Generate blogs, captions, emails, or project ideas instantly."}
                  </p>
                  {tab === "chat" && (
                    <div className="quick-chips">
                      {[
                        "Create a 7-day Python study plan",
                        "Write a polite sick leave email",
                        "Explain REST API in simple words",
                      ].map((q) => (
                        <button key={q} className="chip" onClick={() => callAI("Chat", "chat", q)}>
                          {q}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="thread-list">
                  {tabThreads[tab].map((msg, i) => (
                    <div key={i} className={`msg-row ${msg.role}`}>
                      {msg.role === "ai" && <div className="ai-avatar">✦</div>}
                      <div className="msg-bubble">{msg.text}</div>
                    </div>
                  ))}
                  {loading && (
                    <div className="msg-row ai">
                      <div className="ai-avatar pulse">✦</div>
                      <div className="msg-bubble thinking">Thinking...</div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* FLOATING BOTTOM PROMPT BAR */}
            <div className="prompt-dock">
              <div className="prompt-pill">
                <textarea
                  rows="1"
                  placeholder={
                    tab === "chat"
                      ? "Message SmartAI..."
                      : tab === "summary"
                      ? "Paste text to summarize..."
                      : "Describe the content you want to generate..."
                  }
                  value={tabPrompts[tab]}
                  onChange={(e) => setTabPrompts((prev) => ({ ...prev, [tab]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      callAI(featureMap[tab], tab);
                    }
                  }}
                />
                <button
                  className="send-circle"
                  onClick={() => callAI(featureMap[tab], tab)}
                  disabled={loading || !tabPrompts[tab].trim()}
                >
                  ↑
                </button>
              </div>
            </div>
          </div>
        )}

        {/* DASHBOARD */}
        {tab === "dashboard" && (
          <div className="panel-container">
            <h1 className="page-title">Dashboard</h1>
            <div className="metrics-row">
              <div className="metric-tile"><span>Pending Tasks</span><h2>{pendingCount}</h2></div>
              <div className="metric-tile"><span>Completed</span><h2>{tasks.length - pendingCount}</h2></div>
              <div className="metric-tile"><span>AI Queries</span><h2>{history.length}</h2></div>
            </div>
            <div className="surface-block">
              <h3>✦ AI Daily Recommendations</h3>
              <p className="muted">Get personalized focus tips based on your pending tasks.</p>
              <button className="primary-pill" onClick={() => callAI("Recommend")} disabled={loading}>
                {loading ? "Generating..." : "Generate Recommendations"}
              </button>
              {recommendation && <div className="ai-output">{recommendation}</div>}
            </div>
          </div>
        )}

        {/* SMART TASKS */}
        {tab === "tasks" && (
          <div className="panel-container">
            <h1 className="page-title">Smart Tasks</h1>
            <form className="inline-bar" onSubmit={addTask}>
              <input
                type="text"
                placeholder="Add a new task..."
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
              />
              <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </select>
              <button type="submit" className="primary-pill">Add</button>
            </form>

            <button className="ai-pill" onClick={prioritizeTasks} disabled={loading}>
              {loading ? "Analyzing..." : "✦ AI Prioritize Tasks"}
            </button>
            {priorityAdvice && <div className="ai-output">{priorityAdvice}</div>}

            <div className="task-stack">
              {tasks.map((t) => (
                <div key={t.id} className={`task-row ${t.is_completed ? "done" : ""}`}>
                  <span onClick={() => toggleTask(t)}>
                    {t.is_completed ? "☑️" : "⬜"} {t.title}{" "}
                    <em className={`prio ${t.priority.toLowerCase()}`}>{t.priority}</em>
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <button
                      className="primary-pill"
                      style={{
                        padding: "6px 12px",
                        fontSize: "0.78rem",
                        background: t.is_completed ? "#2e3035" : "#22c55e",
                        color: t.is_completed ? "#9aa0a6" : "#000",
                      }}
                      onClick={() => toggleTask(t)}
                    >
                      {t.is_completed ? "Undo" : "✓ Complete"}
                    </button>
                    <button className="ghost-del" onClick={() => deleteTask(t.id)}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DOCUMENT Q&A */}
        {tab === "docqa" && (
          <div className="panel-container">
            <h1 className="page-title">Document Q&A</h1>
            <form className="surface-block" onSubmit={handleDocQA}>
              <label className="file-drop">
                <input type="file" accept=".pdf,.txt" onChange={(e) => setFile(e.target.files[0])} />
                <span>{file ? `📄 ${file.name}` : "Click to upload PDF or TXT file"}</span>
              </label>
              <input
                type="text"
                className="dark-input"
                placeholder="Ask a question about this document..."
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
              />
              <button type="submit" className="primary-pill" disabled={loading}>
                {loading ? "Analyzing..." : "✦ Ask AI"}
              </button>
            </form>
            {docAnswer && <div className="ai-output">{docAnswer}</div>}
          </div>
        )}

        {/* PROMPT LIBRARY */}
        {tab === "prompts" && (
          <div className="panel-container">
            <h1 className="page-title">Prompt Library</h1>
            <div className="prompt-cards">
              {prompts.map((p) => (
                <div key={p.id} className="surface-block prompt-tile">
                  <span className="tag">{p.category}</span>
                  <h3>{p.title}</h3>
                  <p className="muted">{p.prompt_text}</p>
                  <button
                    className="primary-pill"
                    onClick={() => {
                      setTabPrompts((prev) => ({ ...prev, chat: p.prompt_text }));
                      setTab("chat");
                    }}
                  >
                    Use in Chat
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* HISTORY */}
        {tab === "history" && (
          <div className="panel-container">
            <h1 className="page-title">History</h1>
            {history.length === 0 && <p className="muted">No conversations yet.</p>}
            <div className="history-stack">
              {history.map((h) => {
                const isOpen = selectedHistoryId === h.id;
                return (
                  <div
                    key={h.id}
                    className="surface-block history-tile"
                    onClick={() => setSelectedHistoryId(isOpen ? null : h.id)}
                  >
                    <div className="history-top">
                      <span className="tag">{h.feature_type}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <span className="toggle-lbl">{isOpen ? "Hide ▲" : "Open ▼"}</span>
                        <button
                          className="ghost-del"
                          onClick={(e) => deleteHistory(e, h.id)}
                          title="Delete"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <p className="history-q">{h.user_prompt}</p>
                    {isOpen && <div className="ai-output">{h.ai_response}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}