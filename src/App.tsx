import { useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { LanguageContext, type Lang } from './lib/i18n';
import Layout from './components/Layout';
import Home from './features/search/Home';
import CompetitionDetail from './features/competitions/CompetitionDetail';
import Projects from './features/projects/Projects';
import NotFound from './pages/NotFound';

export default function App() {
  const [lang, setLang] = useState<Lang>('vi');
  const { pathname } = useLocation();
  const section = pathname.startsWith('/c/') ? '/' : pathname;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [section]);
  return (
    <LanguageContext.Provider
      value={{ lang, toggle: () => setLang((l) => (l === 'vi' ? 'en' : 'vi')) }}
    >
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />}>
            <Route path="c/:id" element={<CompetitionDetail />} />
          </Route>
          <Route path="projects" element={<Projects />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </LanguageContext.Provider>
  );
}
