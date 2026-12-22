import { Link } from 'react-router';
import { useAtlasSearch } from '../app/atlasSearch';

/** Shown instead of the login or register form when the player is already logged in. */
function SignedInNote({ username }: { username: string }) {
  const search = useAtlasSearch();
  return (
    <p>
      You are logged in as <strong>{username}</strong>.{' '}
      <Link to={{ pathname: '/', search }}>Back to the menu</Link>
    </p>
  );
}

export default SignedInNote;
