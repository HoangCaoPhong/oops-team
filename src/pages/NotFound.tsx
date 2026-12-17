import { Link } from 'react-router-dom';
import { useT } from '../lib/i18n';

export default function NotFound() {
  const { lang } = useT();
  return (
    <div className="flex flex-col items-center gap-4 py-24 text-center">
      <h1 className="text-5xl font-extrabold">404</h1>
      <p className="text-white/60">
        {lang === 'vi'
          ? 'Ối! Không tìm thấy trang bạn cần.'
          : "Oops! We couldn't find the page you are looking for."}
      </p>
      <Link to="/" className="btn-white px-5 py-2">
        {lang === 'vi' ? 'Về trang chủ' : 'Go home'}
      </Link>
    </div>
  );
}
