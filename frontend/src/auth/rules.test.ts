import { loginErrors, registerErrors } from './rules';

describe('registerErrors', () => {
  it('accepts names of 3 to 20 letters, digits, _ and -, and passwords from 8 characters', () => {
    expect(registerErrors({ username: 'Ann_b-3', password: 'eight ch' })).toEqual({});
    expect(registerErrors({ username: 'a'.repeat(20), password: 'x'.repeat(72) })).toEqual({});
  });

  it.each(['ab', 'a'.repeat(21), 'with space', 'émile', ''])('rejects the username "%s"', (u) => {
    expect(registerErrors({ username: u, password: 'password' })).toHaveProperty('username');
  });

  it('rejects passwords under 8 characters or over 72 bytes in UTF-8', () => {
    expect(registerErrors({ username: 'ann', password: 'seven c' }).password).toMatch(/at least 8/);
    expect(registerErrors({ username: 'ann', password: 'x'.repeat(73) }).password).toMatch(
      /too long/,
    );
    // 37 × "é" is 37 characters but 74 bytes.
    expect(registerErrors({ username: 'ann', password: 'é'.repeat(37) }).password).toMatch(
      /too long/,
    );
  });
});

describe('loginErrors', () => {
  it('only needs both fields filled in', () => {
    expect(loginErrors({ username: 'x', password: 'y' })).toEqual({});
    expect(loginErrors({ username: '', password: '' })).toEqual({
      username: 'is required',
      password: 'is required',
    });
  });
});
