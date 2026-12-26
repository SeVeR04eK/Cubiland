import { usePageTitle } from '@/shared/lib/usePageTitle';
import { ButtonLink, MatPage } from '@/shared/ui';

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <>
      {/* The server answers 200 for every address, so search engines have to be told. */}
      <meta name="robots" content="noindex" />
      <MatPage
        cube="lostCorner"
        title="This piece does not belong here"
        text="The page you are looking for does not exist, or it has moved."
        actions={
          <>
            <ButtonLink to="/">Go to the overview</ButtonLink>
            <ButtonLink to="/timer" kind="secondary">
              Open the timer
            </ButtonLink>
          </>
        }
      />
    </>
  );
}
