import { Link } from 'react-router';

/** Shown instead of the login or register form when the player is already logged in. */
function SignedInNote({ username }: { username: string }) {
  return (
    <p>
      You are logged in as <strong>{username}</strong>. <Link to="/">Back to the menu</Link>
    </p>
  );
}

export default SignedInNote;
