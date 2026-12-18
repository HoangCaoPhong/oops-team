import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useT } from './lib/i18n';
import Layout from './components/Layout';
import Home from './features/search/Home';
import CompetitionDetail from './features/competitions/CompetitionDetail';
import Projects from './features/projects/Projects';
import Profile from './features/profile/Profile';
import Leaderboard from './features/profile/Leaderboard';
import RankingPage from './features/contest-ranking/RankingPage';
import ContestLeaderboard from './features/contest-ranking/ContestLeaderboard';
import Activities from './features/profile/Activities';
import Study from './features/study/Study';
import StudyCourse from './features/study/StudyCourse';
import NotFound from './pages/NotFound';

export default function App() {
  const { pathname, hash } = useLocation();
  const { lang } = useT();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const section = pathname.startsWith('/c/') ? '/' : pathname;
  useEffect(() => {
    const anchor = hash && document.getElementById(hash.slice(1));
    if (anchor) anchor.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [section, hash]);
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />}>
          <Route path="c/:id" element={<CompetitionDetail />} />
        </Route>
        <Route path="projects" element={<Projects />} />
        <Route path="leaderboard" element={<RankingPage />}>
          <Route index element={<Leaderboard />} />
          <Route path="contests" element={<ContestLeaderboard />} />
        </Route>
        <Route path="study" element={<Study />} />
        <Route path="study/:courseId/:lessonId?" element={<StudyCourse />} />
        <Route path="your-activities" element={<Activities />} />
        <Route path="u/:handle" element={<Profile />} />
        <Route path="me" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
