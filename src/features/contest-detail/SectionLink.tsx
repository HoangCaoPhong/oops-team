import { Link, useLocation, type LinkProps } from 'react-router-dom';

// A native hash jump adds a history entry without the dialog's return state.
export default function SectionLink({
  hash,
  onActivate,
  ...props
}: Pick<
  LinkProps,
  'children' | 'className' | 'style' | 'title' | 'aria-label'
> & {
  hash: string;
  onActivate?: () => void;
}) {
  const location = useLocation();
  return (
    <Link
      {...props}
      to={{ pathname: location.pathname, search: location.search, hash }}
      replace
      state={location.state}
      onClick={(event) => {
        if (
          event.button ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        onActivate?.();
        const target = document.getElementById(hash.slice(1));
        target?.focus({ preventScroll: true });
        // App handles changed hashes. A repeated click still needs to scroll.
        if (location.hash === hash) target?.scrollIntoView();
      }}
    />
  );
}
