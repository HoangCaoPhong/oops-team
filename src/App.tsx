import { lazy, Suspense, useEffect } from 'react';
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
import About from './features/about/About';
import Study from './features/study/Study';
import NotFound from './pages/NotFound';

const BusinessLogin = lazy(() => import('./features/b2b/BusinessLogin'));
const Business = lazy(() => import('./features/b2b/Business'));
const Enterprise = lazy(() => import('./features/enterprise/Enterprise'));
const Organizer = lazy(() =>
  import('./features/organizer/ProfessionalOrganizer').then((module) => ({
    default: module.ProfessionalOrganizer,
  })),
);
const StudyCourse = lazy(() => import('./features/study/StudyCourse'));
const Roadmap = lazy(() => import('./features/roadmap/Roadmap'));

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
        <Route
          path="b2b/login"
          element={
            <Suspense
              fallback={
                <p role="status" className="py-8">
                  {lang === 'vi' ? 'Đang tải…' : 'Loading…'}
                </p>
              }
            >
              <BusinessLogin />
            </Suspense>
          }
        />
        <Route
          path="b2b"
          element={
            <Suspense
              fallback={
                <p role="status" className="py-8">
                  {lang === 'vi' ? 'Đang tải…' : 'Loading…'}
                </p>
              }
            >
              <Business />
            </Suspense>
          }
        />
        <Route path="about" element={<About />} />
        <Route
          path="enterprise"
          element={
            <Suspense
              fallback={
                <p role="status" className="py-8">
                  {lang === 'vi'
                    ? 'Đang tải trang doanh nghiệp…'
                    : 'Loading Enterprise…'}
                </p>
              }
            >
              <Enterprise />
            </Suspense>
          }
        />
        <Route
          path="organizer"
          element={
            <Suspense
              fallback={
                <p role="status" className="py-8">
                  {lang === 'vi'
                    ? 'Đang tải trang ban tổ chức…'
                    : 'Loading Organizer…'}
                </p>
              }
            >
              <Organizer />
            </Suspense>
          }
        />
        <Route path="projects" element={<Projects />} />
        <Route
          path="roadmap"
          element={
            <Suspense
              fallback={
                <p role="status" className="py-8">
                  {lang === 'vi' ? 'Đang tải bài test…' : 'Loading assessment…'}
                </p>
              }
            >
              <Roadmap />
            </Suspense>
          }
        />
        <Route path="leaderboard" element={<RankingPage />}>
          <Route index element={<ContestLeaderboard />} />
          <Route path="people" element={<Leaderboard />} />
          <Route path="contests" element={<ContestLeaderboard />} />
        </Route>
        <Route path="study" element={<Study />} />
        <Route
          path="study/:courseId/:lessonId?"
          element={
            <Suspense
              fallback={
                <p role="status" className="py-8">
                  {lang === 'vi' ? 'Đang tải khóa học…' : 'Loading course…'}
                </p>
              }
            >
              <StudyCourse />
            </Suspense>
          }
        />
        <Route path="your-activities" element={<Activities />} />
        <Route path="u/:handle" element={<Profile />} />
        <Route path="me" element={<Profile />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
