import { useEffect, useState } from 'react';
import { Routes, Route, Link, useParams } from 'react-router-dom';
import { api } from './api.js';
import { useL } from './i18n.jsx';
import Admin from './Admin.jsx';

const nm = (o, l, k = 'name') => o?.[`${k}_${l}`] ?? '';
const fmt = (d, l) => (d ? new Date(d).toLocaleString(l === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');
function useData(path) {
  const [d, setD] = useState(null), [e, setE] = useState(null);
  useEffect(() => { setD(null); api(path).then(setD).catch(setE); }, [path]);
  return [d, e];
}
const Load = ({ d, e, children }) => (e ? <p className="muted">⚠ {e.message}</p> : d ? children : <p className="muted">…</p>);
const Pic = ({ src }) => (src ? <img className="ph" src={src} alt="" /> : <div className="ph">⚽</div>);

function Shell({ children }) {
  const { t, lang, setLang } = useL();
  return (<>
    <header><Link to="/" className="logo">🏆 {lang === 'ar' ? 'ملاعب الحي' : 'Local Cup'}</Link>
      <nav><Link to="/admin">{t('admin')}</Link><button onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{t('lang')}</button></nav></header>
    <main>{children}</main></>);
}

function Home() {
  const { t, lang } = useL();
  const [d, e] = useData('/tournaments');
  return (<Load d={d} e={e}>
    <div className="hero"><h1>{t('tagline')}</h1></div>
    {d && [['ongoing', 'current'], ['upcoming', 'upcoming'], ['finished', 'past']].map(([s, k]) => {
      const list = d.filter((x) => x.status === s);
      return (<section key={s}><h2>{t(k)}</h2><div className="grid">
        {list.length ? list.map((x) => (
          <Link key={x.id} to={`/t/${x.slug}`} className={`card ${x.status}`}>
            <h3>{nm(x, lang)}</h3><p className="muted">{x.start_date?.slice(0, 10)} → {x.end_date?.slice(0, 10)}</p>
            {s === 'finished' && x.champion_name_en && <p className="champ">👑 {t('champion')}: {x[`champion_name_${lang}`]}</p>}
          </Link>)) : <p className="muted">{t('empty')}</p>}
      </div></section>);
    })}</Load>);
}

function Tournament() {
  const { slug } = useParams(); const { t, lang } = useL();
  const [d, e] = useData(`/tournaments/${slug}`);
  const [st, setSt] = useState({});
  useEffect(() => { d && api(`/tournaments/${d.id}/standings`).then(setSt).catch(() => {}); }, [d]);
  return (<Load d={d} e={e}>{d && (() => {
    const tn = Object.fromEntries(d.teams.map((x) => [x.id, x]));
    const vn = Object.fromEntries(d.venues.map((x) => [x.id, x]));
    return (<>
      <h1>{nm(d, lang)}</h1><p className="muted">{nm(d, lang, 'description')}</p>
      <h2>{t('teams')}</h2><div className="grid">{d.teams.map((x) => <Link key={x.id} className="card" to={`/team/${x.id}`}>{nm(x, lang)} {x.group_label && <span className="muted">({x.group_label})</span>}</Link>)}</div>
      <h2>{t('standings')}</h2>
      {Object.entries(st).map(([g, rows]) => (<table key={g}><caption>{g}</caption><tbody>
        <tr><th></th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr>
        {rows.map((r) => <tr key={r.id}><td>{nm(r, lang)}</td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gd}</td><td><b>{r.pts}</b></td></tr>)}</tbody></table>))}
      <h2>{t('matches')}</h2>
      {d.matches.map((m) => (<div className="row" key={m.id}>
        <span>{nm(tn[m.home_team_id], lang)} {m.home_score ?? ''} - {m.away_score ?? ''} {nm(tn[m.away_team_id], lang)}</span>
        <span className="muted">{fmt(m.kickoff_at, lang)} {vn[m.venue_id] && `• ${nm(vn[m.venue_id], lang)}`}</span></div>))}
    </>);
  })()}</Load>);
}

function Team() {
  const { id } = useParams(); const { t, lang } = useL();
  const [d, e] = useData(`/teams/${id}`);
  return (<Load d={d} e={e}>{d && (<>
    <h1>{nm(d, lang)}</h1><p className="muted">{nm(d, lang, 'description')}</p>
    <h2>{t('squad')}</h2><div className="grid">{d.players.map((p) => (
      <Link key={p.id} className="card" to={`/player/${p.id}`} style={{ textAlign: 'center' }}><Pic src={p.photo_url} /><b>{p.shirt_number} {nm(p, lang)}</b><div className="muted">{p.position} • {p.rating ?? '-'}</div></Link>))}</div>
    <h2>{t('matches')}</h2>{d.matches.map((m) => (<div className="row" key={m.id}>
      <span>{m[`home_${lang}`]} {m.home_score ?? ''} - {m.away_score ?? ''} {m[`away_${lang}`]}</span>
      <span className="muted">{fmt(m.kickoff_at, lang)} {m[`venue_${lang}`] && `• ${m[`venue_${lang}`]}`}</span></div>))}
  </>)}</Load>);
}

function Player() {
  const { id } = useParams(); const { t, lang } = useL();
  const [d, e] = useData(`/players/${id}`);
  return (<Load d={d} e={e}>{d && (<div style={{ textAlign: 'center' }}>
    <Pic src={d.photo_url} /><h1>{nm(d, lang)}</h1><p className="muted">{d.position} • #{d.shirt_number} • {t('rating')}: <b className="champ">{d.rating ?? '-'}</b></p>
    <p>{nm(d, lang, 'bio')}</p>
    <h2>{t('awards')}</h2>{d.awards.length ? d.awards.map((a) => <p key={a.id} className="champ">🏅 {nm(a, lang, 'title')}</p>) : <p className="muted">{t('empty')}</p>}
    <h2>{t('achievements')}</h2>{d.achievements.length ? d.achievements.map((a) => <p key={a.id}>⭐ {nm(a, lang, 'title')} {a.year}</p>) : <p className="muted">{t('empty')}</p>}
  </div>)}</Load>);
}

function Vote() {
  const { token } = useParams(); const { t, lang } = useL();
  const [p, e] = useData(`/polls/public/${token}`);
  const [msg, setMsg] = useState('');
  const go = async (id) => {
    try { await api(`/polls/public/${token}/vote`, { method: 'POST', body: { player_id: id } }); setMsg(t('voted')); }
    catch (x) { setMsg(x.message === 'already_voted' ? t('already') : x.message); }
  };
  return (<Load d={p} e={e}>{p && (<>
    <h1>{nm(p, lang, 'title')}</h1>{msg && <p className="champ">{msg}</p>}
    {p.status === 'upcoming' && <p>{t('notyet')}</p>}
    {p.status === 'open' && <div className="grid">{p.candidates.map((c) => (
      <button key={c.id} className="card pick" onClick={() => go(c.id)}><Pic src={c.photo_url} /><b>{nm(c, lang)}</b><div className="muted">{c[`team_${lang}`]}</div></button>))}</div>}
    {p.status === 'closed' && <><p>{t('closed')}</p>{p.results.map((r, i) => <p key={r.id}>{i + 1}. {nm(r, lang)} — {r.votes}</p>)}</>}
  </>)}</Load>);
}

export default function App() {
  return (<Shell><Routes>
    <Route path="/" element={<Home />} /><Route path="/t/:slug" element={<Tournament />} />
    <Route path="/team/:id" element={<Team />} /><Route path="/player/:id" element={<Player />} />
    <Route path="/vote/:token" element={<Vote />} /><Route path="/admin" element={<Admin />} />
  </Routes></Shell>);
}