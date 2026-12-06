import { createContext, useContext, useEffect, useState } from 'react';
const D = {
  ar: { current: 'البطولات الحالية', upcoming: 'البطولات القادمة', past: 'البطولات السابقة', champion: 'البطل', teams: 'الفرق',
    matches: 'المباريات', standings: 'الترتيب', squad: 'التشكيلة', rating: 'التقييم', achievements: 'الإنجازات', awards: 'الجوائز',
    voted: 'تم تسجيل صوتك 🎉', already: 'لقد صوّتَّ بالفعل', closed: 'التصويت مغلق — النتائج:', notyet: 'التصويت لم يبدأ بعد',
    admin: 'لوحة التحكم', login: 'دخول', email: 'البريد', password: 'كلمة السر', send: 'تنفيذ', lang: 'English', empty: 'لا يوجد', vs: 'ضد',
    tagline: 'كل بطولات الحي في مكان واحد' },
  en: { current: 'Live Tournaments', upcoming: 'Upcoming', past: 'Hall of Fame', champion: 'Champion', teams: 'Teams',
    matches: 'Fixtures', standings: 'Standings', squad: 'Squad', rating: 'Rating', achievements: 'Achievements', awards: 'Awards',
    voted: 'Your vote is in 🎉', already: 'You already voted', closed: 'Voting closed — results:', notyet: 'Voting has not started yet',
    admin: 'Admin', login: 'Login', email: 'Email', password: 'Password', send: 'Run', lang: 'العربية', empty: 'Nothing yet', vs: 'vs',
    tagline: 'Every local league, one place' },
};
const Ctx = createContext();
export const useL = () => useContext(Ctx);
export function LangProvider({ children }) {
  const [lang, setLang] = useState(localStorage.getItem('lang') || 'ar');
  useEffect(() => {
    localStorage.setItem('lang', lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  return <Ctx.Provider value={{ lang, setLang, t: (k) => D[lang][k] ?? k }}>{children}</Ctx.Provider>;
}
