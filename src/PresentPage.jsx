/* eslint-disable */
// ─── STUDY PRESENTER ROUTE ───────────────────────────────────────────────────
//   #/present                    list of your presentations
//   #/present/<id>               edit and present (laptop)
//   #/present/<id>/projector     the projector window (opened by the presenter)
// Uses the shared Supabase client, so signing in here or in the reading app
// signs you in on both.
import { useEffect, useRef, useState } from "react";
import { supabase } from "./supabaseClient";
import { mountPresenter, migrateStudy, newStudy, uploadInlineImages, idbGet, PRESENTER_VERSION, applyThemeVars, normTheme, themeName } from "./presenter/engine";

const FONT_HREF = "https://fonts.googleapis.com/css2?family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,500;0,7..72,600;1,7..72,400&display=swap";

const css = `
.spl{position:fixed;inset:0;overflow-y:auto;background:radial-gradient(120% 80% at 50% 0%,var(--raise,#221c30) 0%,var(--bg,#16131f) 55%,var(--bar,#110e18) 100%);color:var(--ink,#f3ecdc);font-family:Literata,Georgia,serif;-webkit-font-smoothing:antialiased}
.spl *{box-sizing:border-box}
.spl-wrap{max-width:980px;margin:0 auto;padding:clamp(20px,4vw,48px) clamp(16px,4vw,32px) 80px}
.spl-top{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:6px}
.spl h1{margin:0;font-size:clamp(30px,5vw,44px);font-weight:600;line-height:1.05}
.spl a{color:var(--gold,#d4bd6a)}
.spl-sub{margin:0 0 22px;color:var(--soft,#b9b0c9);font-size:15px}
.spl-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:18px}
.spl-btn{min-height:42px;padding:0 16px;border-radius:10px;border:1px solid var(--line,rgba(212,189,106,.3));background:var(--btn,#262035);color:var(--ink,#f3ecdc);font:inherit;font-size:15px;cursor:pointer;white-space:nowrap}
.spl-btn:hover{border-color:var(--gold,#d4bd6a)}.spl-btn:focus-visible{outline:2px solid var(--gold,#d4bd6a);outline-offset:2px}
.spl-btn.primary{background:var(--gold,#d4bd6a);color:var(--on-gold,#1a1522);border-color:var(--gold,#d4bd6a);font-weight:600}
.spl-btn.small{min-height:34px;padding:0 11px;font-size:14px}
.spl-btn.danger{color:var(--bad,#e08a8a)}.spl-btn.armed{background:#7a2e2e;border-color:#c46a6a;color:#fff}
.spl-btn:disabled{opacity:.45;cursor:default}
.spl-search{flex:1;min-width:180px;min-height:42px;padding:0 12px;border-radius:10px;border:1px solid var(--line,rgba(212,189,106,.3));background:var(--field,#141120);color:var(--ink,#f3ecdc);font:inherit;font-size:16px}
.spl-search:focus{outline:2px solid var(--gold,#d4bd6a);border-color:transparent}
.spl-list{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.spl-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 16px;align-items:center;padding:14px 16px;border-radius:12px;border:1px solid var(--line,rgba(212,189,106,.22));background:var(--panel,#1d1929)}
.spl-card:hover{border-color:var(--gold,#d4bd6a)}
.spl-open{all:unset;cursor:pointer;display:block;min-width:0}
.spl-open:focus-visible{outline:2px solid var(--gold,#d4bd6a);outline-offset:4px;border-radius:6px}
.spl-title{font-size:20px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.spl-meta{font-size:14px;color:var(--dim,#857d95);margin-top:3px}
.spl-acts{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.spl-status{margin-top:22px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;color:var(--soft,#b9b0c9);white-space:pre-wrap;background:var(--field,#141120);border:1px solid var(--line,rgba(212,189,106,.22));border-radius:8px;padding:10px 12px}
.spl-msg{padding:12px 14px;border-radius:10px;background:var(--raise,#2a2338);border:1px solid var(--gold,#d4bd6a);margin-bottom:14px;font-size:15px}
.spl-msg.err{border-color:var(--bad,#e08a8a)}
.spl-empty{color:var(--dim,#857d95);font-style:italic;padding:18px 0}
.spl-form{max-width:380px;display:grid;gap:10px}
.spl-form input{min-height:44px;padding:0 12px;border-radius:10px;border:1px solid var(--line,rgba(212,189,106,.3));background:var(--field,#141120);color:var(--ink,#f3ecdc);font:inherit;font-size:16px}
@media(max-width:600px){.spl-card{grid-template-columns:1fr}.spl-acts{justify-content:flex-start}}
`;

function useFonts() {
  useEffect(() => {
    if (document.getElementById("spl-fonts")) return;
    const l = document.createElement("link"); l.id = "spl-fonts"; l.rel = "stylesheet"; l.href = FONT_HREF; document.head.appendChild(l);
  }, []);
}

function Shell({ children, theme }) {
  useFonts();
  const el = useRef(null);
  useEffect(() => { applyThemeVars(el.current, theme || null); }, [theme]);
  return <div className="spl" ref={el}><style>{css}</style><div className="spl-wrap">{children}</div></div>;
}

// Your default colours (presenter_prefs). Missing table or no row = built-in Dark gold.
async function loadPrefs() {
  try {
    const { data, error } = await supabase.from("presenter_prefs").select("data").maybeSingle();
    if (error) return { theme: null, note: /presenter_prefs/.test(error.message || "") || error.code === "PGRST205" || error.code === "42P01" ? "not set up yet (run presenter_prefs.sql)" : error.message };
    const t = data && data.data && data.data.theme;
    return { theme: t ? normTheme(t) : null, note: "" };
  } catch (e) { return { theme: null, note: e.message }; }
}

// Two-click confirm (no pop-up dialogs): first click arms the button for a few seconds.
function useArm() {
  const [armed, setArmed] = useState(null);
  const t = useRef(null);
  useEffect(() => () => clearTimeout(t.current), []);
  return [armed, key => {
    if (armed === key) { clearTimeout(t.current); setArmed(null); return true; }
    setArmed(key); clearTimeout(t.current); t.current = setTimeout(() => setArmed(null), 3500); return false;
  }];
}

const when = s => {
  const d = new Date(s);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) + " " +
    d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};
const countsOf = data => {
  const items = (data && data.items) || [];
  const passages = items.filter(i => i.type !== "slide"), slides = items.length - passages.length;
  const phrases = passages.reduce((n, p) => n + ((p.phrases || []).length), 0);
  const s = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return [s(passages.length, "passage"), s(phrases, "phrase"), slides ? s(slides, "slide") : ""].filter(Boolean).join(" · ");
};

export default function PresentPage({ route }) {
  const parts = String(route || "").replace(/^#\/present\/?/, "").split("/").filter(Boolean);
  const id = parts[0] || null, role = parts[1] === "projector" ? "projector" : "app";
  const [user, setUser] = useState(undefined);   // undefined while checking
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data: l } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => l.subscription.unsubscribe();
  }, []);
  if (user === undefined) return <Shell><p className="spl-sub">Checking sign-in…</p></Shell>;
  if (!user) return <SignIn />;
  if (id) return <EngineHost key={id + role} id={id} role={role} user={user} />;
  return <Library user={user} />;
}

function SignIn() {
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function go(e) {
    e.preventDefault(); setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
    if (error) setErr(error.message);
    setBusy(false);
  }
  return (
    <Shell>
      <div className="spl-top"><h1>Presentations</h1><a href="#/">← Daily readings</a></div>
      <p className="spl-sub">Sign in with your Bible app account to see your presentations.</p>
      {err && <div className="spl-msg err">{err}</div>}
      <form className="spl-form" onSubmit={go}>
        <input type="email" autoComplete="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
        <input type="password" autoComplete="current-password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} />
        <button className="spl-btn primary" disabled={busy || !email || !pw}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </Shell>
  );
}

function EngineHost({ id, role, user }) {
  const host = useRef(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let destroy = null, cancelled = false;
    (async () => {
      const [{ data, error }, prefs] = await Promise.all([
        supabase.from("presentations").select("id, title, data, updated_at, deleted_at").eq("id", id).maybeSingle(), loadPrefs()]);
      const pending = role === "app" ? await idbGet(id) : null;
      if (cancelled) return;
      let row = data;
      if (!row && pending && pending.data) row = { id, title: pending.data.title, data: pending.data, updated_at: null };   // offline: use this device's copy
      if (!row) { setErr(error ? `Couldn't load the presentation: ${error.message}` : "That presentation wasn't found. It may have been deleted, or belong to another account."); return; }
      destroy = mountPresenter(host.current, { supabase, user, row, pending, role, defaultTheme: prefs.theme });
    })();
    return () => { cancelled = true; if (destroy) destroy(); };
  }, [id, role, user.id]);
  if (err) return <Shell><div className="spl-msg err">{err}</div><a href="#/present">← Presentations</a></Shell>;
  return <div ref={host} />;
}

function Library({ user }) {
  const [rows, setRows] = useState(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [q, setQ] = useState(""), [bin, setBin] = useState(false), [busy, setBusy] = useState(false), [loadedAt, setLoadedAt] = useState(null);
  const [armed, arm] = useArm();
  const fileRef = useRef(null);
  const [prefs, setPrefs] = useState({ theme: null, note: "" });

  async function load() {
    const { data, error } = await supabase.from("presentations").select("id, title, data, updated_at, deleted_at").order("updated_at", { ascending: false });
    if (error) { setErr(`Couldn't load presentations: ${error.message}`); return; }
    setErr(""); setRows(data || []); setLoadedAt(new Date());
  }
  useEffect(() => { load(); loadPrefs().then(setPrefs); document.title = "Presentations"; }, []);

  const open = id => { location.hash = `#/present/${id}`; };
  async function create(study, title) {
    const { data, error } = await supabase.from("presentations").insert({ title: title || study.title || "Untitled", data: study, format: 3 }).select("id").single();
    if (error) throw error;
    return data.id;
  }
  async function onNew() {
    setBusy(true);
    try { open(await create(newStudy(), "New presentation")); }
    catch (e) { setErr(`Couldn't create it: ${e.message}`); setBusy(false); }
  }
  async function onImport(file) {
    setBusy(true); setMsg(`Importing ${file.name}…`); setErr("");
    try {
      const text = await file.text();
      let raw = null;
      if (/^\s*[{[]/.test(text)) { const j = JSON.parse(text); raw = j && j.kind === "study-presenter" ? j.study : j; }
      else { const el = new DOMParser().parseFromString(text, "text/html").getElementById("study"); raw = el && JSON.parse(el.textContent); }
      if (!raw) throw new Error("that file doesn't contain a presentation");
      const study = migrateStudy(raw);
      const id = await create(study);
      const moved = await uploadInlineImages(supabase, user.id, id, study);
      if (moved) await supabase.from("presentations").update({ data: study }).eq("id", id);
      await supabase.from("presentation_snapshots").insert({ presentation_id: id, data: study, reason: "import" });
      setMsg(`Imported “${study.title}”${moved ? ` with ${moved} picture${moved === 1 ? "" : "s"}` : ""}.`);
      await load();
    } catch (e) { setErr(`Couldn't import ${file.name}: ${e.message}`); setMsg(""); }
    setBusy(false);
  }
  async function act(fn, done) {
    setBusy(true);
    const { error } = await fn();
    if (error) setErr(error.message); else { setErr(""); if (done) setMsg(done); }
    await load(); setBusy(false);
  }
  const duplicate = r => act(() => supabase.from("presentations").insert({ title: r.title + " (copy)", data: r.data, format: 3 }), `Made a copy of “${r.title}”.`);
  const toBin = r => arm("bin" + r.id) && act(() => supabase.from("presentations").update({ deleted_at: new Date().toISOString() }).eq("id", r.id), `Moved “${r.title}” to the bin.`);
  const restore = r => act(() => supabase.from("presentations").update({ deleted_at: null }).eq("id", r.id), `Restored “${r.title}”.`);
  const forever = r => arm("del" + r.id) && act(() => supabase.from("presentations").delete().eq("id", r.id), `Deleted “${r.title}” for good.`);

  const all = rows || [], active = all.filter(r => !r.deleted_at), binned = all.filter(r => r.deleted_at);
  const shown = (bin ? binned : active).filter(r => !q.trim() || (r.title || "").toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <Shell theme={prefs.theme}>
      <div className="spl-top"><h1>{bin ? "Bin" : "Presentations"}</h1><a href="#/">← Daily readings</a></div>
      <p className="spl-sub">{bin ? "Presentations you've moved to the bin. Restore one, or delete it for good." : "Open one to edit or present it. Changes save to the cloud as you work."}</p>
      {msg && <div className="spl-msg" role="status">{msg}</div>}
      {err && <div className="spl-msg err" role="alert">{err}</div>}
      <div className="spl-bar">
        {!bin && <button className="spl-btn primary" disabled={busy} onClick={onNew}>+ New presentation</button>}
        {!bin && <button className="spl-btn" disabled={busy} onClick={() => fileRef.current.click()}>Import a file…</button>}
        <input type="search" className="spl-search" placeholder="Search by title" value={q} onChange={e => setQ(e.target.value)} />
        <button className="spl-btn" onClick={() => setBin(b => !b)}>{bin ? "← Back to presentations" : `Bin (${binned.length})`}</button>
        <input ref={fileRef} type="file" accept=".html,.htm,.json,text/html,application/json" hidden
          onChange={e => { const f = e.target.files[0]; e.target.value = ""; if (f) onImport(f); }} />
      </div>
      {rows === null && !err ? <p className="spl-empty">Loading…</p> : shown.length === 0 ? (
        <p className="spl-empty">{q ? "Nothing matches that search." : bin ? "The bin is empty." : "No presentations yet. Start a new one, or import a file you made with the single-file version."}</p>
      ) : (
        <ul className="spl-list">
          {shown.map(r => (
            <li key={r.id} className="spl-card">
              {bin ? <div><div className="spl-title">{r.title || "Untitled"}</div><div className="spl-meta">Moved to the bin {when(r.deleted_at)} · {countsOf(r.data)}</div></div>
                : <button className="spl-open" onClick={() => open(r.id)}><div className="spl-title">{r.title || "Untitled"}</div><div className="spl-meta">Edited {when(r.updated_at)} · {countsOf(r.data)}</div></button>}
              <div className="spl-acts">
                {bin ? <>
                  <button className="spl-btn small" disabled={busy} onClick={() => restore(r)}>Restore</button>
                  <button className={`spl-btn small danger${armed === "del" + r.id ? " armed" : ""}`} disabled={busy} onClick={() => forever(r)}>{armed === "del" + r.id ? "Click again to delete" : "Delete for good"}</button>
                </> : <>
                  <button className="spl-btn small primary" onClick={() => open(r.id)}>Open</button>
                  <button className="spl-btn small" disabled={busy} onClick={() => duplicate(r)}>Duplicate</button>
                  <button className={`spl-btn small danger${armed === "bin" + r.id ? " armed" : ""}`} disabled={busy} onClick={() => toBin(r)}>{armed === "bin" + r.id ? "Click again" : "Move to bin"}</button>
                </>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="spl-status">{`Signed in as ${user.email}\n${active.length} presentation${active.length === 1 ? "" : "s"} · ${binned.length} in the bin${loadedAt ? ` · list loaded ${when(loadedAt)}` : ""}\nDefault colours: ${prefs.note ? prefs.note : prefs.theme ? themeName(prefs.theme) : "Dark gold (built in)"}\nStudy Presenter ${PRESENTER_VERSION}`}</div>
    </Shell>
  );
}
