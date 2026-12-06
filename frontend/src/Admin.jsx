import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useL } from './i18n.jsx';

const FL = { name_ar: ['Name (Arabic)', 'الاسم بالعربي'], name_en: ['Name (English)', 'الاسم بالإنجليزي'], address: ['Address', 'العنوان'],
  slug: ['URL name (English, no spaces, e.g. ramadan-cup-2026)', 'اسم الرابط (إنجليزي بدون مسافات، مثال: ramadan-cup-2026)'],
  start_date: ['Start date', 'تاريخ البداية'], end_date: ['End date', 'تاريخ النهاية'], teams_count: ['Number of teams', 'عدد الفرق'],
  groups_count: ['Number of groups', 'عدد المجموعات'], venue_ids: ['Venues', 'الملاعب'], status: ['Status', 'الحالة'], position: ['Position', 'المركز'],
  shirt_number: ['Shirt number', 'رقم القميص'], rating: ['Rating (0-10)', 'التقييم (0-10)'], photo_url: ['Photo link', 'رابط الصورة'],
  player: ['Player', 'اللاعب'], title_ar: ['Title (Arabic)', 'العنوان بالعربي'], title_en: ['Title (English)', 'العنوان بالإنجليزي'], year: ['Year', 'السنة'],
  start_at: ['Start date & time', 'تاريخ ووقت البداية'], interval_minutes: ['Minutes per match', 'دقائق لكل مباراة'],
  qualifiers_per_group: ['Qualifiers per group', 'المتأهلون من كل مجموعة'], home_score: ['Home goals', 'أهداف المضيف'], away_score: ['Away goals', 'أهداف الضيف'],
  penalty_winner_id: ['Penalty winner (if tied)', 'الفائز بالترجيح (لو تعادل)'], type: ['Poll type', 'نوع التصويت'],
  match_id: ['Match (needed for Man of the Match)', 'المباراة (لرجل المباراة)'], duration_hours: ['Open for (hours)', 'مدة التصويت (بالساعات)'] };
const OPT = { best_player: ['Best Player', 'أفضل لاعب'], best_goalkeeper: ['Best Goalkeeper', 'أفضل حارس'], top_scorer: ['Top Scorer', 'الهداف'],
  man_of_match: ['Man of the Match', 'رجل المباراة'], custom: ['Custom', 'مخصص'], upcoming: ['Upcoming', 'قادمة'], ongoing: ['Ongoing', 'جارية'],
  finished: ['Finished', 'منتهية'], scheduled: ['Scheduled', 'مجدولة'], live: ['Live', 'مباشرة'], postponed: ['Postponed', 'مؤجلة'],
  GK: ['Goalkeeper', 'حارس'], DEF: ['Defender', 'مدافع'], MID: ['Midfielder', 'وسط'], FWD: ['Forward', 'مهاجم'] };
const ol = (arr, lang) => arr.map((v) => [v, OPT[v]?.[lang === 'ar' ? 1 : 0] || v]);
const conv = (v, t) => (t === 'num' ? Number(v) : t === 'dt' ? new Date(v).toISOString() : v);
const Panel = ({ title, hint, children }) => <section className="panel"><h3>{title}</h3>{hint && <p className="muted">{hint}</p>}{children}</section>;

function Form({ fields, onSubmit, label, compact }) {
  const { lang } = useL();
  const [err, setErr] = useState(''), [ok, setOk] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); const form = e.target, f = new FormData(form), b = {};
    for (const x of fields) {
      const v = x.multi ? f.getAll(x.name).filter(Boolean) : (f.get(x.name) || '').toString().trim();
      if (!v || (Array.isArray(v) && !v.length)) continue;
      b[x.name] = conv(v, x.type);
    }
    try { setErr(''); await onSubmit(b); form.reset(); setOk(true); setTimeout(() => setOk(false), 2500); }
    catch (x) { setErr(x.message + (x.data?.details ? ' → ' + x.data.details.map((d) => (FL[d.path.join('.')]?.[lang === 'ar' ? 1 : 0] || d.path.join('.'))).join(', ') : '')); }
  };
  return (<form className={compact ? 'fg compact' : 'fg'} onSubmit={submit}>
    {fields.map((x) => (<label className="f" key={x.name}><span>{FL[x.name]?.[lang === 'ar' ? 1 : 0] || x.name}</span>
      {x.multi ? <div className="checks">{x.options.length ? x.options.map(([v, l]) => <label key={v}><input type="checkbox" name={x.name} value={v} /> {l}</label>) : <small className="muted">—</small>}</div>
        : x.options ? <select name={x.name}><option value="">—</option>{x.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        : <input name={x.name} type={x.type === 'date' ? 'date' : x.type === 'dt' ? 'datetime-local' : x.type === 'num' ? 'number' : 'text'} step="any" />}</label>))}
    <div className="fa"><button className="primary">{label || (lang === 'ar' ? 'حفظ' : 'Save')}</button>{ok && <span className="okmsg">✔</span>}{err && <span className="errmsg">⚠ {err}</span>}</div></form>);
}

function PollRow({ p, S }) {
  const [qr, setQr] = useState(null), [res, setRes] = useState(null), [msg, setMsg] = useState('');
  return (<div className="mrow"><b>{p.title_en}</b> <span className="chip">{p.type}</span> <span className="chip">{p.status}</span> <span className="chip">{p.total_votes} {S('votes', 'صوت')}</span>
    <div className="chips">
      <button className="sec" onClick={async () => { const r = await fetch(`/api/polls/${p.id}/qr`, { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } }); setQr(URL.createObjectURL(await r.blob())); }}>QR</button>
      <button className="sec" onClick={async () => setRes(await api(`/polls/${p.id}/results`))}>{S('Results', 'النتائج')}</button>
      <button className="sec" onClick={async () => { try { await api(`/polls/${p.id}/award`, { method: 'POST', body: {} }); setMsg(S('Award published 🏅', 'اتنشرت الجائزة 🏅')); } catch (x) { setMsg(x.message); } }}>{S('Publish award', 'نشر الجائزة')}</button></div>
    {qr && <div><img src={qr} width="200" alt="QR" style={{ background: '#fff', padding: 8, borderRadius: 8 }} /><br /><a href={qr} download="poll-qr.png">⬇ PNG</a> <small className="muted">{p.vote_url}</small></div>}
    {res && <p>{res.map((r) => `${r.name_en}: ${r.votes}`).join(' • ') || S('No votes yet', 'لا أصوات بعد')}</p>}{msg && <p className="okmsg">{msg}</p>}</div>);
}

function Dash({ out }) {
  const { lang } = useL(); const S = (en, ar) => (lang === 'ar' ? ar : en);
  const [ts, setTs] = useState([]), [vn, setVn] = useState([]), [slug, setSlug] = useState(''), [T, setT] = useState(null), [polls, setPolls] = useState([]);
  const [teamId, setTeamId] = useState(''), [pl, setPl] = useState([]), [prev, setPrev] = useState(null), [info, setInfo] = useState(''), [tab, setTab] = useState('teams');
  const loadAll = useCallback(async () => { setTs(await api('/tournaments')); setVn(await api('/venues')); }, []);
  const loadT = useCallback(async () => {
    if (!slug) return setT(null);
    const d = await api('/tournaments/' + slug); setT(d); setPolls(await api(`/tournaments/${d.id}/polls`).catch(() => []));
  }, [slug]);
  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { loadT(); }, [loadT]);
  useEffect(() => { teamId ? api('/teams/' + teamId).then((d) => setPl(d.players)) : setPl([]); }, [teamId, T]);
  const reload = () => { loadT(); loadAll(); };
  const send = (path, method = 'POST') => async (b) => { const r = await api(path, { method, body: b }); reload(); return r; };
  const tn = T ? Object.fromEntries(T.teams.map((x) => [x.id, x.name_en])) : {};
  const opt = (arr) => arr.map((x) => [x.id, x.name_en]);
  const df = [{ name: 'start_at', type: 'dt' }, { name: 'interval_minutes', type: 'num' }];
  const TABS = [['teams', S('Teams & Players', 'الفرق واللاعبين')], ['draw', S('Draw', 'القرعة')], ['matches', S('Matches & Results', 'المباريات والنتائج')],
    ['knockout', S('Knockout', 'خروج المغلوب')], ['polls', S('Voting & QR', 'التصويت و QR')], ['settings', S('Settings', 'الإعدادات')]];

  return (<>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h2>{S('Admin panel', 'لوحة التحكم')}</h2><button className="sec" onClick={out}>{S('Logout', 'خروج')}</button></div>
    <div className="two">
      <Panel title={S('1. Add a venue', '1. إضافة ملعب')} hint={S('Optional. Add the pitches your matches will be played on.', 'اختياري. ضيف الملاعب اللي هتتلعب عليها المباريات.')}>
        <Form fields={[{ name: 'name_ar' }, { name: 'name_en' }, { name: 'address' }]} onSubmit={send('/venues')} label={S('Add venue', 'إضافة ملعب')} /></Panel>
      <Panel title={S('2. Create a tournament', '2. إنشاء بطولة')} hint={S('Then select it below to manage teams, matches and voting.', 'وبعدها اختارها من تحت علشان تدير الفرق والمباريات والتصويت.')}>
        <Form fields={[{ name: 'name_ar' }, { name: 'name_en' }, { name: 'slug' }, { name: 'start_date', type: 'date' }, { name: 'end_date', type: 'date' },
          { name: 'teams_count', type: 'num' }, { name: 'groups_count', type: 'num' }, { name: 'venue_ids', multi: true, options: opt(vn) }]} onSubmit={send('/tournaments')} label={S('Create tournament', 'إنشاء البطولة')} /></Panel>
    </div>
    <Panel title={S('3. Choose a tournament to manage', '3. اختار البطولة اللي هتديرها')}>
      <select className="big" value={slug} onChange={(e) => { setSlug(e.target.value); setTeamId(''); setPrev(null); setInfo(''); }}>
        <option value="">{S('— select —', '— اختار —')}</option>{ts.map((t) => <option key={t.id} value={t.slug}>{t.name_en} / {t.name_ar} ({OPT[t.status]?.[lang === 'ar' ? 1 : 0]})</option>)}</select></Panel>
    {T && (<>
      <h2>{lang === 'ar' ? T.name_ar : T.name_en}</h2>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setInfo(''); }}>{l}</button>)}</div>
      {info && <div className="info">{info}</div>}

      {tab === 'teams' && (<>
        <Panel title={`${S('Teams', 'الفرق')} (${T.teams.length}/${T.teams_count})`}>
          <div className="chips">{T.teams.map((t) => <span className="chip" key={t.id}>{t.name_en}{t.group_label ? ` (${t.group_label})` : ''}</span>)}</div>
          <Form fields={[{ name: 'name_ar' }, { name: 'name_en' }]} onSubmit={send(`/tournaments/${T.id}/teams`)} label={S('Add team', 'إضافة فريق')} /></Panel>
        <Panel title={S('Players', 'اللاعبين')} hint={S('Choose a team first.', 'اختار الفريق الأول.')}>
          <select className="big" value={teamId} onChange={(e) => setTeamId(e.target.value)}><option value="">{S('— select team —', '— اختار الفريق —')}</option>{T.teams.map((t) => <option key={t.id} value={t.id}>{t.name_en}</option>)}</select>
          {teamId && (<>
            <div className="chips">{pl.map((p) => <span className="chip" key={p.id}>#{p.shirt_number ?? '-'} {p.name_en}</span>)}</div>
            <Form fields={[{ name: 'name_ar' }, { name: 'name_en' }, { name: 'position', options: ol(['GK', 'DEF', 'MID', 'FWD'], lang) },
              { name: 'shirt_number', type: 'num' }, { name: 'rating', type: 'num' }, { name: 'photo_url' }]} onSubmit={send(`/teams/${teamId}/players`)} label={S('Add player', 'إضافة لاعب')} />
            <h4>{S('Add an achievement to a player', 'إضافة إنجاز للاعب')}</h4>
            <Form fields={[{ name: 'player', options: opt(pl) }, { name: 'title_ar' }, { name: 'title_en' }, { name: 'year', type: 'num' }]}
              onSubmit={async ({ player, ...b }) => { await api(`/players/${player}/achievements`, { method: 'POST', body: b }); }} label={S('Add achievement', 'إضافة إنجاز')} /></>)}</Panel></>)}

      {tab === 'draw' && (<>
        <Panel title={S('Random draw', 'القرعة العشوائية')} hint={S('Pick the first kickoff time and match length, preview the draw, re-run it if you like, then save.', 'اختار وقت أول مباراة ومدة المباراة، شوف القرعة، كررها لو عايز، وبعدين ثبّتها.')}>
          <Form fields={df} label={S('Preview draw', 'معاينة القرعة')} onSubmit={async (b) => setPrev(await api(`/tournaments/${T.id}/draw`, { method: 'POST', body: { ...b, preview: true } }))} />
          {prev && <div className="chips">{prev.groups.map((g) => <span className="chip" key={g.label}><b>{g.label}:</b> {g.teams.map((t) => t.name_en).join(' • ')}</span>)}</div>}</Panel>
        {prev && <Panel title={S('Happy with it? Save the draw and schedule', 'عجبتك؟ ثبّت القرعة والجدول')}>
          <Form fields={df} label={S('Save draw', 'تثبيت القرعة')} onSubmit={async (b) => { await send(`/tournaments/${T.id}/draw`)({ ...b, preview: false }); setPrev(null); setInfo(S('Draw saved ✔ — see Matches tab', 'تم تثبيت القرعة ✔ — شوف تاب المباريات')); }} /></Panel>}</>)}

      {tab === 'matches' && <Panel title={S('Matches & results', 'المباريات والنتائج')} hint={S('Enter goals and set status to Finished. For tied knockout games choose the penalty winner.', 'اكتب الأهداف واختار الحالة "منتهية". لو تعادل في خروج المغلوب اختار الفائز بالترجيح.')}>
        {T.matches.length ? T.matches.map((m) => (<div className="mrow" key={m.id}><b>{tn[m.home_team_id]} {m.home_score ?? ''} – {m.away_score ?? ''} {tn[m.away_team_id]}</b>{' '}
          <small className="muted">{m.stage}{m.group_label ? ' ' + m.group_label : ''} • {m.kickoff_at?.slice(0, 16).replace('T', ' ')} • {OPT[m.status]?.[lang === 'ar' ? 1 : 0]}</small>
          <Form compact fields={[{ name: 'home_score', type: 'num' }, { name: 'away_score', type: 'num' }, { name: 'status', options: ol(['scheduled', 'live', 'finished', 'postponed'], lang) },
            { name: 'penalty_winner_id', options: T.teams.filter((t) => t.id === m.home_team_id || t.id === m.away_team_id).map((t) => [t.id, t.name_en]) }]}
            onSubmit={async (b) => { await api('/matches/' + m.id, { method: 'PUT', body: b }); reload(); }} /></div>)) : <p className="muted">{S('No matches yet — run the draw first.', 'مفيش مباريات — اعمل القرعة الأول.')}</p>}</Panel>}

      {tab === 'knockout' && <Panel title={S('Knockout rounds', 'أدوار خروج المغلوب')} hint={S('First click builds the first round from the groups. Each next click builds the next round from the winners. After the final, the last click crowns the champion.', 'أول ضغطة بتبني أول دور من المجموعات، وكل ضغطة بعدها بتبني الدور اللي بعده من الفايزين. بعد النهائي آخر ضغطة بتحدد البطل.')}>
        <Form fields={[{ name: 'qualifiers_per_group', type: 'num' }, ...df]} label={S('Build next round', 'ابني الدور التالي')}
          onSubmit={async (b) => { const r = await send(`/tournaments/${T.id}/knockout`)(b); setInfo(r.finished ? S('🏆 Champion set!', '🏆 تم تحديد البطل!') : `${S('Created round', 'اتعمل الدور')}: ${r.stage}`); }} /></Panel>}

      {tab === 'polls' && (<>
        <Panel title={S('New vote', 'تصويت جديد')} hint={S('Creates a QR code you can share. Voting is open for the number of hours you set.', 'بيعمل QR تشاركه مع الجمهور، والتصويت بيفضل مفتوح للساعات اللي تحددها.')}>
          <Form fields={[{ name: 'type', options: ol(['best_player', 'best_goalkeeper', 'top_scorer', 'man_of_match', 'custom'], lang) }, { name: 'title_ar' }, { name: 'title_en' },
            { name: 'match_id', options: T.matches.map((m) => [m.id, `${tn[m.home_team_id]} v ${tn[m.away_team_id]}`]) }, { name: 'duration_hours', type: 'num' }]}
            onSubmit={send(`/tournaments/${T.id}/polls`)} label={S('Create vote', 'إنشاء التصويت')} /></Panel>
        <Panel title={S('Existing votes', 'التصويتات الحالية')}>{polls.length ? polls.map((p) => <PollRow key={p.id} p={p} S={S} />) : <p className="muted">{S('None yet', 'لا يوجد')}</p>}</Panel></>)}

      {tab === 'settings' && (<>
        <Panel title={S('Tournament status', 'حالة البطولة')}><Form fields={[{ name: 'status', options: ol(['upcoming', 'ongoing', 'finished'], lang) }]} onSubmit={send('/tournaments/' + T.id, 'PUT')} /></Panel>
        <Panel title={S('Danger zone', 'منطقة الخطر')} hint={S('Deleting is allowed for the system admin only.', 'الحذف متاح لمدير النظام فقط.')}>
          <button className="danger" onClick={async () => { if (confirm(S('Delete this tournament permanently?', 'تحذف البطولة نهائياً؟'))) { try { await api('/tournaments/' + T.id, { method: 'DELETE' }); setSlug(''); loadAll(); } catch (x) { alert(x.message); } } }}>🗑 {S('Delete tournament', 'حذف البطولة')}</button></Panel></>)}
    </>)}</>);
}

export default function Admin() {
  const { t, lang } = useL();
  const [ok, setOk] = useState(!!localStorage.getItem('token')), [err, setErr] = useState('');
  const login = async (ev) => {
    ev.preventDefault(); const f = new FormData(ev.target);
    try { const r = await api('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); localStorage.setItem('token', r.token); setOk(true); }
    catch (x) { setErr(x.message === 'invalid_credentials' ? (lang === 'ar' ? 'البريد أو كلمة السر غلط' : 'Wrong email or password') : x.message); }
  };
  if (!ok) return (<form className="panel fg" style={{ maxWidth: 420, margin: '40px auto' }} onSubmit={login}>
    <label className="f"><span>{t('email')}</span><input name="email" type="email" /></label>
    <label className="f"><span>{t('password')}</span><input name="password" type="password" /></label>
    <div className="fa"><button className="primary">{t('login')}</button>{err && <span className="errmsg">⚠ {err}</span>}</div></form>);
  return <Dash out={() => { localStorage.removeItem('token'); setOk(false); }} />;
}